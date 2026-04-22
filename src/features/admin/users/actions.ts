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
  await svc.promoteToAdmin({ adminId: adminId(session), userId });
  revalidatePath(`/admin/users/${userId}`);
}
export async function demoteAction(userId: string) {
  const session = await auth();
  await svc.demoteFromAdmin({ adminId: adminId(session), userId });
  revalidatePath(`/admin/users/${userId}`);
}
export async function deleteUserAction(userId: string) {
  const session = await auth();
  await svc.deleteUser({ adminId: adminId(session), userId });
  redirect('/admin/users');
}
