import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';

const TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour per spec

function generateToken(): { token: string; tokenHash: string } {
  // 32 bytes -> ~43 base64url characters of entropy.
  const raw = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(raw).digest('hex');
  return { token: raw, tokenHash };
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export type RequestResult =
  | { issued: true; token: string; name: string; email: string }
  | { issued: false };

export async function requestPasswordReset(email: string): Promise<RequestResult> {
  const normalized = email.toLowerCase().trim();
  const user = await prisma.user.findUnique({
    where: { email: normalized },
    select: { id: true, status: true, name: true, email: true },
  });
  if (!user || user.status !== 'approved') return { issued: false };

  const { token, tokenHash } = generateToken();
  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
    },
  });
  return { issued: true, token, name: user.name, email: user.email };
}

export type ConsumeResult =
  | { ok: true }
  | { ok: false; code: 'invalid_token' };

export async function consumePasswordReset(args: {
  token: string;
  newPassword: string;
}): Promise<ConsumeResult> {
  const tokenHash = hashToken(args.token);

  return prisma.$transaction(async (tx) => {
    const row = await tx.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true, consumedAt: true },
    });
    if (!row) return { ok: false as const, code: 'invalid_token' as const };
    if (row.consumedAt) return { ok: false as const, code: 'invalid_token' as const };
    if (row.expiresAt.getTime() < Date.now()) {
      return { ok: false as const, code: 'invalid_token' as const };
    }

    const passwordHash = await bcrypt.hash(args.newPassword, 12);
    await tx.user.update({
      where: { id: row.userId },
      data: { passwordHash },
    });
    await tx.passwordResetToken.update({
      where: { id: row.id },
      data: { consumedAt: new Date() },
    });
    await tx.passwordResetToken.updateMany({
      where: { userId: row.userId, consumedAt: null, id: { not: row.id } },
      data: { consumedAt: new Date() },
    });
    return { ok: true as const };
  });
}
