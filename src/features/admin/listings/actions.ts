'use server';

import { redirect } from 'next/navigation';
import {
  adminHideListing,
  adminUnhideListing,
  adminDeleteListing,
  adminUpdateListing,
} from './service';
import { createListingSchema, type CreateListingInput } from '@/features/listings/schema';
import { revalidateListingPages } from '@/features/listings/revalidate';
import { requireAdminId } from '@/features/shared';
import { collectFieldErrors } from '@/lib/zod-errors';
import {
  notifySubscribersOfPriceDrop,
  readPriceSnapshot,
} from '@/features/listings/notifications';

export async function adminHideListingAction(listingId: string) {
  const adminId = await requireAdminId();
  await adminHideListing({ adminId, listingId });
  revalidateListingPages(listingId);
}

export async function adminUnhideListingAction(listingId: string) {
  const adminId = await requireAdminId();
  await adminUnhideListing({ adminId, listingId });
  revalidateListingPages(listingId);
}

export async function adminDeleteListingAction(listingId: string) {
  const adminId = await requireAdminId();
  await adminDeleteListing({ adminId, listingId });
  redirect('/');
}

export async function adminUpdateListingAction(
  listingId: string,
  input: CreateListingInput,
): Promise<
  | { ok: true }
  | { ok: false; code: 'invalid' | 'forbidden' | 'error'; fieldErrors?: Record<string, string> }
> {
  const adminId = await requireAdminId().catch(() => null);
  if (!adminId) return { ok: false, code: 'forbidden' };
  const parsed = createListingSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, code: 'invalid', fieldErrors: collectFieldErrors(parsed.error.issues) };
  }
  // A failed snapshot read must not turn a working save into an error — it
  // just means we can't tell if the price dropped, so no email goes out.
  const before = await readPriceSnapshot(listingId).catch(() => null);
  try {
    await adminUpdateListing({ adminId, listingId, input: parsed.data });
    revalidateListingPages(listingId);
    // Fire-and-forget — flaky SMTP shouldn't block the edit flow.
    if (before) {
      void notifySubscribersOfPriceDrop({ listingId, before }).catch(() => {/* transport errors swallowed */});
    }
    return { ok: true };
  } catch {
    return { ok: false, code: 'error' };
  }
}
