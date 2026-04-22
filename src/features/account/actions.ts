'use server';

import { revalidatePath } from 'next/cache';
import { auth, signOut } from '@/lib/auth';
import {
  updateProfile,
  changePassword,
  selfDeleteUser,
  type ChangePasswordResult,
} from './service';
import {
  profileSchema,
  changePasswordSchema,
  type ProfileInput,
  type ChangePasswordInput,
} from './schema';

async function requireSessionUserId(): Promise<string> {
  const session = await auth();
  if (!session?.user?.id) throw new Error('unauthorized');
  return session.user.id;
}

export type ProfileResult = { ok: true } | { ok: false; code: 'invalid' | 'error' };

export async function updateProfileAction(input: ProfileInput): Promise<ProfileResult> {
  const userId = await requireSessionUserId().catch(() => null);
  if (!userId) return { ok: false, code: 'error' };
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };
  try {
    await updateProfile({ userId, input: parsed.data });
    revalidatePath('/account/profile');
    return { ok: true };
  } catch {
    return { ok: false, code: 'error' };
  }
}

export type ChangePasswordActionResult =
  | { ok: true }
  | { ok: false; code: 'invalid' | 'wrong_password' | 'error' };

export async function changePasswordAction(
  input: ChangePasswordInput,
): Promise<ChangePasswordActionResult> {
  const userId = await requireSessionUserId().catch(() => null);
  if (!userId) return { ok: false, code: 'error' };
  const parsed = changePasswordSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };
  try {
    const r: ChangePasswordResult = await changePassword({ userId, input: parsed.data });
    if (!r.ok) {
      if (r.code === 'wrong_password') return { ok: false, code: 'wrong_password' };
      return { ok: false, code: 'error' };
    }
    return { ok: true };
  } catch {
    return { ok: false, code: 'error' };
  }
}

export async function selfDeleteAction() {
  const userId = await requireSessionUserId();
  await selfDeleteUser({ userId });
  // signOut throws a NEXT_REDIRECT internally when redirectTo is set,
  // so nothing after this line runs.
  await signOut({ redirectTo: '/' });
}
