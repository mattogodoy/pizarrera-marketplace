'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { env } from '@/lib/env';
import { sendEmail } from '@/lib/email';
import {
  newSignupAdminEmail,
  signupAcknowledgementEmail,
} from '@/lib/email-templates';
import { limiters } from '@/lib/rate-limit';
import { signupSchema } from './schema';
import { createPendingUser } from './service';

export type SignupResult =
  | { ok: true }
  | { ok: false; code: 'invalid' | 'duplicate' | 'error'; fieldErrors?: Record<string, string[]> };

export async function signupAction(formData: FormData): Promise<SignupResult> {
  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
  const gate = limiters.signup.check(ip);
  if (!gate.allowed) return { ok: false, code: 'error' };

  const parsed = signupSchema.safeParse({
    name: formData.get('name'),
    email: formData.get('email'),
    phone: formData.get('phone'),
    address: formData.get('address') ?? '',
    password: formData.get('password'),
  });
  if (!parsed.success) {
    return { ok: false, code: 'invalid', fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const existing = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (existing) return { ok: false, code: 'duplicate' };

  let user;
  try {
    user = await createPendingUser(parsed.data);
  } catch {
    return { ok: false, code: 'error' };
  }

  const admins = await prisma.user.findMany({
    where: { isAdmin: true, status: 'approved' },
    select: { email: true },
  });

  const ack = signupAcknowledgementEmail({ name: user.name });
  const alert = newSignupAdminEmail({
    userName: user.name,
    userEmail: user.email,
    approvalUrl: `${env.APP_URL}/admin/users/${user.id}`,
  });

  await Promise.allSettled([
    sendEmail({ to: user.email, ...ack }),
    admins.length
      ? sendEmail({ to: admins.map((a) => a.email), ...alert })
      : Promise.resolve(),
  ]);

  redirect('/signup?sent=1');
}
