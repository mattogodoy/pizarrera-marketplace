'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { env } from '@/lib/env';
import { sendEmail } from '@/lib/email';
import {
  newSignupAdminEmail,
  signupAcknowledgementEmail,
  passwordResetEmail,
} from '@/lib/email-templates';
import { limiters } from '@/lib/rate-limit';
import { signupSchema } from './schema';
import { createPendingUser } from './service';
import {
  requestResetSchema,
  resetPasswordSchema,
  type RequestResetInput,
  type ResetPasswordInput,
} from './password-reset-schema';
import {
  requestPasswordReset,
  consumePasswordReset,
} from './password-reset-service';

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

export async function requestResetAction(
  input: RequestResetInput,
): Promise<{ ok: true } | { ok: false; code: 'invalid' | 'rate_limited' }> {
  const parsed = requestResetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };

  // Per-email throttle first — prevents an attacker from burning the per-IP
  // budget by hammering one address.
  const perEmail = limiters.passwordReset.check(`reset:email:${parsed.data.email}`);
  if (!perEmail.allowed) return { ok: true }; // silent no-op

  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
  const gate = limiters.passwordReset.check(`reset:${ip}`);
  if (!gate.allowed) return { ok: false, code: 'rate_limited' };

  const result = await requestPasswordReset(parsed.data.email);
  if (result.issued) {
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: parsed.data.email },
      select: { name: true, email: true },
    });
    await sendEmail({
      to: user.email,
      ...passwordResetEmail({
        name: user.name,
        resetUrl: `${env.APP_URL}/reset-password?token=${encodeURIComponent(result.token)}`,
      }),
    }).catch(() => {/* transport logs */});
  }
  // Always return ok — never reveal whether the email exists.
  return { ok: true };
}

export async function resetPasswordAction(
  input: ResetPasswordInput,
): Promise<{ ok: true } | { ok: false; code: 'invalid' | 'invalid_token' }> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };
  const r = await consumePasswordReset({
    token: parsed.data.token,
    newPassword: parsed.data.password,
  });
  if (!r.ok) return { ok: false, code: 'invalid_token' };
  return { ok: true };
}
