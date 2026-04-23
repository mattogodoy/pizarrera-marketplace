'use server';

import { revalidatePath } from 'next/cache';
import { signOut } from '@/lib/auth';
import { ownsUploadPath } from '@/lib/uploads';
import { requireSessionUserId } from '@/features/shared';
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

export type ProfileResult = { ok: true } | { ok: false; code: 'invalid' | 'error' };

export async function updateProfileAction(input: ProfileInput): Promise<ProfileResult> {
  const userId = await requireSessionUserId().catch(() => null);
  if (!userId) return { ok: false, code: 'error' };
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };
  // A non-null avatarPath must belong to this user. Null ('clear the
  // avatar') and undefined ('leave unchanged') are both fine.
  if (parsed.data.avatarPath && !ownsUploadPath(parsed.data.avatarPath, userId)) {
    return { ok: false, code: 'invalid' };
  }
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
