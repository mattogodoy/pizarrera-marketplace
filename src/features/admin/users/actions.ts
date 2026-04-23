'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { Session } from 'next-auth';
import { auth } from '@/lib/auth';
import * as svc from './service';

function adminId(session: Session | null): string {
  if (!session?.user?.id || !session.user.isAdmin) throw new Error('forbidden');
  return session.user.id;
}

export async function approveUserAction(userId: string) {
  const session = await auth();
  await svc.approveUser({ adminId: adminId(session), userId });
  revalidatePath('/admin/users');
  revalidatePath(`/admin/users/${userId}`);
}
export async function rejectUserAction(userId: string, note?: string) {
  const session = await auth();
  await svc.rejectUser({ adminId: adminId(session), userId, note });
  revalidatePath('/admin/users');
  revalidatePath(`/admin/users/${userId}`);
}
export async function promoteAction(userId: string) {
  const session = await auth();
  try {
    await svc.promoteToAdmin({ adminId: adminId(session), userId });
  } catch (e) {
    if (e instanceof svc.NotMainAdminError) throw new Error('forbidden');
    throw e;
  }
  revalidatePath(`/admin/users/${userId}`);
}
export async function demoteAction(userId: string) {
  const session = await auth();
  try {
    await svc.demoteFromAdmin({ adminId: adminId(session), userId });
  } catch (e) {
    if (e instanceof svc.NotMainAdminError) throw new Error('forbidden');
    if (e instanceof svc.CannotDemoteMainAdminError) throw new Error('cannot_demote_main_admin');
    throw e;
  }
  revalidatePath(`/admin/users/${userId}`);
}
export async function deleteUserAction(userId: string) {
  const session = await auth();
  await svc.deleteUser({ adminId: adminId(session), userId });
  redirect('/admin/users');
}

export type SetPasswordResult =
  | { ok: true }
  | { ok: false; code: 'invalid' | 'forbidden' | 'admin_target' | 'error' };

export async function setUserPasswordAction(
  userId: string,
  newPassword: string,
): Promise<SetPasswordResult> {
  const session = await auth();
  const id = ((): string | null => {
    try { return adminId(session); } catch { return null; }
  })();
  if (!id) return { ok: false, code: 'forbidden' };
  if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 200) {
    return { ok: false, code: 'invalid' };
  }
  try {
    await svc.setUserPassword({ adminId: id, userId, newPassword });
    revalidatePath(`/admin/users/${userId}`);
    return { ok: true };
  } catch (e) {
    if (e instanceof svc.AdminTargetError) return { ok: false, code: 'admin_target' };
    return { ok: false, code: 'error' };
  }
}
