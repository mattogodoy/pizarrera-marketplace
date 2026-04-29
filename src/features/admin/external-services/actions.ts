'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import {
  createExternalService,
  updateExternalService,
  deleteExternalService,
} from './service';
import { externalServiceSchema, type ExternalServiceInput } from './schema';
import { revalidateListingPages } from '@/features/listings/revalidate';
import { notifySubscribersOfNewListing } from '@/features/listings/notifications';
import { requireAdminId } from '@/features/shared';
import { collectFieldErrors } from '@/lib/zod-errors';

type Result =
  | { ok: true; id: string }
  | { ok: false; code: 'invalid' | 'forbidden' | 'error'; fieldErrors?: Record<string, string> };

export async function createExternalServiceAction(input: ExternalServiceInput): Promise<Result> {
  const adminId = await requireAdminId().catch(() => null);
  if (!adminId) return { ok: false, code: 'forbidden' };
  const parsed = externalServiceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, code: 'invalid', fieldErrors: collectFieldErrors(parsed.error.issues) };
  }
  try {
    const listing = await createExternalService({ adminId, input: parsed.data });
    revalidateListingPages();
    revalidatePath('/admin');
    void notifySubscribersOfNewListing({
      listingId: listing.id,
      listingTitle: listing.title,
      kind: 'service',
      ownerId: null,
      ownerName: parsed.data.contact.name,
    }).catch(() => {/* transport errors swallowed */});
    return { ok: true, id: listing.id };
  } catch {
    return { ok: false, code: 'error' };
  }
}

export async function updateExternalServiceAction(
  listingId: string,
  input: ExternalServiceInput,
): Promise<
  | { ok: true }
  | { ok: false; code: 'invalid' | 'forbidden' | 'error'; fieldErrors?: Record<string, string> }
> {
  const adminId = await requireAdminId().catch(() => null);
  if (!adminId) return { ok: false, code: 'forbidden' };
  const parsed = externalServiceSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, code: 'invalid', fieldErrors: collectFieldErrors(parsed.error.issues) };
  }
  try {
    await updateExternalService({ adminId, listingId, input: parsed.data });
    revalidateListingPages(listingId);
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
