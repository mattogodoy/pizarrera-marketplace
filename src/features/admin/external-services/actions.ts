'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import {
  createExternalService,
  updateExternalService,
  deleteExternalService,
} from './service';
import { externalServiceSchema, type ExternalServiceInput } from './schema';
import { requireAdminId } from '@/features/admin/shared';

type Result =
  | { ok: true; id: string }
  | { ok: false; code: 'invalid' | 'forbidden' | 'error' };

export async function createExternalServiceAction(input: ExternalServiceInput): Promise<Result> {
  const adminId = await requireAdminId().catch(() => null);
  if (!adminId) return { ok: false, code: 'forbidden' };
  const parsed = externalServiceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };
  try {
    const listing = await createExternalService({ adminId, input: parsed.data });
    revalidatePath('/services');
    revalidatePath('/');
    revalidatePath('/admin');
    return { ok: true, id: listing.id };
  } catch {
    return { ok: false, code: 'error' };
  }
}

export async function updateExternalServiceAction(
  listingId: string,
  input: ExternalServiceInput,
): Promise<{ ok: true } | { ok: false; code: 'invalid' | 'forbidden' | 'error' }> {
  const adminId = await requireAdminId().catch(() => null);
  if (!adminId) return { ok: false, code: 'forbidden' };
  const parsed = externalServiceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };
  try {
    await updateExternalService({ adminId, listingId, input: parsed.data });
    revalidatePath(`/listing/${listingId}`);
    revalidatePath('/services');
    return { ok: true };
  } catch {
    return { ok: false, code: 'error' };
  }
}

export async function deleteExternalServiceAction(listingId: string) {
  const adminId = await requireAdminId();
  await deleteExternalService({ adminId, listingId });
  redirect('/admin/external-services');
}
