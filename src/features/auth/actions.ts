'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { env } from '@/lib/env';
import { sendEmail } from '@/lib/email';
import {
  newSignupAdminEmail,
  signupAcknowledgementEmail,
  passwordResetEmail,
} from '@/lib/email-templates';
import { limiters } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/ip';
import { collectFieldErrors } from '@/lib/zod-errors';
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
  | { ok: false; code: 'invalid' | 'duplicate' | 'error'; fieldErrors?: Record<string, string> };

export async function signupAction(formData: FormData): Promise<SignupResult> {
  const h = await headers();
  const ip = getClientIp(h);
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
    return { ok: false, code: 'invalid', fieldErrors: collectFieldErrors(parsed.error.issues) };
  }

  // Rely on the users.email @unique constraint rather than a pre-check —
  // the pre-check has a TOCTOU race with concurrent submits of the same
  // email. P2002 = unique constraint violation.
  let user;
  try {
    user = await createPendingUser(parsed.data);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return { ok: false, code: 'duplicate' };
    }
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
  const ip = getClientIp(h);
  const gate = limiters.passwordReset.check(`reset:${ip}`);
  if (!gate.allowed) return { ok: false, code: 'rate_limited' };

  const result = await requestPasswordReset(parsed.data.email);
  if (result.issued) {
    await sendEmail({
      to: result.email,
      ...passwordResetEmail({
        name: result.name,
        resetUrl: `${env.APP_URL}/reset-password?token=${encodeURIComponent(result.token)}`,
      }),
    }).catch(() => {/* transport logs */});
  }
  // Always return ok — never reveal whether the email exists.
  return { ok: true };
}

// Called by the LoginForm ONLY after signIn already failed. Auth.js v5 beta
// flattens authorize() errors to a generic 'CredentialsSignin', so our
// STATUS:pending / STATUS:rejected / STATUS:deleted markers never reach the
// client. This action looks up the user by email and reveals only the three
// non-approved statuses. Approved users and unknown emails both return
// 'none', so a wrong password still shows the generic "invalid" message.
export async function checkLoginStatusAction(
  email: string,
): Promise<'none' | 'pending' | 'rejected' | 'deleted'> {
  const normalized = (email ?? '').toLowerCase().trim();
  if (!normalized) return 'none';
  const user = await prisma.user.findUnique({
    where: { email: normalized },
    select: { status: true },
  });
  if (!user) return 'none';
  if (user.status === 'pending' || user.status === 'rejected' || user.status === 'deleted') {
    return user.status;
  }
  return 'none';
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
