import bcrypt from 'bcryptjs';
import { withAudit } from '@/lib/audit';
import { sendEmail } from '@/lib/email';
import { accountApprovedEmail, accountRejectedEmail } from '@/lib/email-templates';
import { env } from '@/lib/env';
import type { User } from '@prisma/client';

type Args = { adminId: string; userId: string };

export async function approveUser({ adminId, userId }: Args): Promise<User> {
  const updated = await withAudit(
    { adminId, action: 'approved_user', targetType: 'user', targetId: userId },
    async (tx) => {
      const before = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      const result = await tx.user.update({
        where: { id: userId },
        data: { status: 'approved', approvedAt: new Date(), approvedById: adminId },
      });
      return { result, snapshot: { email: before.email, name: before.name } };
    },
  );
  await sendEmail({
    to: updated.email,
    ...accountApprovedEmail({ name: updated.name, loginUrl: `${env.APP_URL}/login` }),
  }).catch(() => {/* transport logs */});
  return updated;
}

export async function rejectUser({ adminId, userId, note }: Args & { note?: string }): Promise<User> {
  const updated = await withAudit(
    { adminId, action: 'rejected_user', targetType: 'user', targetId: userId, notes: note ?? null },
    async (tx) => {
      const before = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      const result = await tx.user.update({ where: { id: userId }, data: { status: 'rejected' } });
      return { result, snapshot: { email: before.email, name: before.name } };
    },
  );
  await sendEmail({
    to: updated.email,
    ...accountRejectedEmail({ name: updated.name, note }),
  }).catch(() => {});
  return updated;
}

// Thrown when a regular admin tries to promote/demote another user.
// Only the main admin (isMainAdmin=true) can manage the admin role.
export class NotMainAdminError extends Error {
  constructor() {
    super('not_main_admin');
    this.name = 'NotMainAdminError';
  }
}

// Thrown when trying to demote the main admin through this UI — main-admin
// changes must go through a privileged out-of-band path to avoid
// locking the system's root of trust.
export class CannotDemoteMainAdminError extends Error {
  constructor() {
    super('cannot_demote_main_admin');
    this.name = 'CannotDemoteMainAdminError';
  }
}

async function assertMainAdmin(
  tx: Parameters<Parameters<typeof withAudit>[1]>[0],
  adminId: string,
): Promise<void> {
  const caller = await tx.user.findUnique({
    where: { id: adminId },
    select: { isMainAdmin: true },
  });
  if (!caller?.isMainAdmin) throw new NotMainAdminError();
}

export async function promoteToAdmin({ adminId, userId }: Args): Promise<User> {
  return withAudit(
    { adminId, action: 'promoted_admin', targetType: 'user', targetId: userId },
    async (tx) => {
      await assertMainAdmin(tx, adminId);
      const before = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      const result = await tx.user.update({ where: { id: userId }, data: { isAdmin: true } });
      return { result, snapshot: { email: before.email, previouslyAdmin: before.isAdmin } };
    },
  );
}

export async function demoteFromAdmin({ adminId, userId }: Args): Promise<User> {
  return withAudit(
    { adminId, action: 'demoted_admin', targetType: 'user', targetId: userId },
    async (tx) => {
      await assertMainAdmin(tx, adminId);
      const before = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      if (before.isMainAdmin) throw new CannotDemoteMainAdminError();
      const result = await tx.user.update({ where: { id: userId }, data: { isAdmin: false } });
      return { result, snapshot: { email: before.email, previouslyAdmin: before.isAdmin } };
    },
  );
}

export async function deleteUser({ adminId, userId }: Args): Promise<User> {
  return withAudit(
    { adminId, action: 'deleted_user', targetType: 'user', targetId: userId },
    async (tx) => {
      const before = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      const anon = `deleted-${crypto.randomUUID()}@local`;
      const result = await tx.user.update({
        where: { id: userId },
        data: { status: 'deleted', email: anon, isAdmin: false },
      });
      await tx.listing.updateMany({ where: { ownerId: userId }, data: { state: 'hidden' } });
      await tx.passwordResetToken.updateMany({
        where: { userId, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      return { result, snapshot: { email: before.email, name: before.name, phone: before.phone } };
    },
  );
}

// Thrown when setUserPassword refuses to act on another admin. Prevents
// lateral takeover: one admin shouldn't be able to hijack another admin's
// account via this back door. An admin who needs a new password uses
// /account/profile (with their current password) or /forgot-password.
export class AdminTargetError extends Error {
  constructor() {
    super('admin_target');
    this.name = 'AdminTargetError';
  }
}

export async function setUserPassword({
  adminId,
  userId,
  newPassword,
}: Args & { newPassword: string }): Promise<User> {
  const passwordHash = await bcrypt.hash(newPassword, 12);
  return withAudit(
    { adminId, action: 'set_user_password', targetType: 'user', targetId: userId },
    async (tx) => {
      const before = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      if (before.isAdmin) throw new AdminTargetError();
      const result = await tx.user.update({
        where: { id: userId },
        data: { passwordHash },
      });
      // Burn any outstanding reset tokens so they can't be used after the
      // admin set a new password.
      await tx.passwordResetToken.updateMany({
        where: { userId, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      // Snapshot records WHO got their password reset, never the password.
      return { result, snapshot: { email: before.email, name: before.name } };
    },
  );
}
