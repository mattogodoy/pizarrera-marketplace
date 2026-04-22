'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { acceptSuggestion, rejectSuggestion } from './service';
import { requireAdminId } from '@/features/admin/shared';

export async function acceptSuggestionAction(suggestionId: string) {
  const adminId = await requireAdminId();
  await acceptSuggestion({ adminId, suggestionId });
  revalidatePath('/admin/suggestions');
  redirect('/admin/external-services/new');
}

export async function rejectSuggestionAction(suggestionId: string, note?: string) {
  const adminId = await requireAdminId();
  await rejectSuggestion({ adminId, suggestionId, note });
  revalidatePath('/admin/suggestions');
  revalidatePath(`/admin/suggestions/${suggestionId}`);
}
