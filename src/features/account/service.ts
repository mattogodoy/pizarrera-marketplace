import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import type { User } from '@prisma/client';
import { profileSchema, changePasswordSchema, type ProfileInput, type ChangePasswordInput } from './schema';

export async function updateProfile(args: { userId: string; input: ProfileInput }): Promise<User> {
  const input = profileSchema.parse(args.input);
  return prisma.user.update({
    where: { id: args.userId },
    data: {
      name: input.name,
      phone: input.phone,
      address: input.address && input.address.length > 0 ? input.address : null,
      // Only touch avatarPath when the caller explicitly sent a value
      // (string to set, null to clear). Undefined leaves the column alone.
      ...(input.avatarPath !== undefined ? { avatarPath: input.avatarPath } : {}),
      notifyOnNewListing: input.notifyOnNewListing,
    },
  });
}

export type ChangePasswordResult =
  | { ok: true }
  | { ok: false; code: 'wrong_password' | 'user_not_found' };

export async function changePassword(args: {
  userId: string;
  input: ChangePasswordInput;
}): Promise<ChangePasswordResult> {
  const input = changePasswordSchema.parse(args.input);
  const user = await prisma.user.findUnique({
    where: { id: args.userId },
    select: { id: true, passwordHash: true },
  });
  if (!user) return { ok: false, code: 'user_not_found' };
  const match = await bcrypt.compare(input.currentPassword, user.passwordHash);
  if (!match) return { ok: false, code: 'wrong_password' };
  const newHash = await bcrypt.hash(input.newPassword, 12);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: newHash } });
  return { ok: true };
}

export async function selfDeleteUser(args: { userId: string }): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const current = await tx.user.findUniqueOrThrow({ where: { id: args.userId } });
    if (current.status === 'deleted') return;
    const anon = `deleted-${crypto.randomUUID()}@local`;
    await tx.user.update({
      where: { id: args.userId },
      data: { status: 'deleted', email: anon, isAdmin: false },
    });
    await tx.listing.updateMany({
      where: { ownerId: args.userId },
      data: { state: 'hidden' },
    });
    // Burn outstanding reset tokens.
    await tx.passwordResetToken.updateMany({
      where: { userId: args.userId, consumedAt: null },
      data: { consumedAt: new Date() },
    });
  });
}
