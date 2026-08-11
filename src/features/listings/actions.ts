'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { limiters } from '@/lib/rate-limit';
import { ownsUploadPath } from '@/lib/uploads';
import { getClientIp } from '@/lib/ip';
import { requireSessionUserId } from '@/features/shared';
import {
  createListing,
  updateListing,
  setListingState,
  deleteListing,
} from './service';
import { createListingSchema, type CreateListingInput } from './schema';
import { revalidateListingPages } from './revalidate';
import {
  notifySubscribersOfNewListing,
  notifySubscribersOfPriceDrop,
  readPriceSnapshot,
} from './notifications';
import type { ListingState } from '@prisma/client';

export async function createListingAction(
  input: CreateListingInput,
): Promise<{ ok: true; id: string } | { ok: false; code: 'invalid' | 'rate_limited' | 'error' }> {
  const userId = await requireSessionUserId().catch(() => null);
  if (!userId) return { ok: false, code: 'error' };

  const h = await headers();
  const ip = getClientIp(h);
  const gate = limiters.createListing.check(`${userId}:${ip}`);
  if (!gate.allowed) return { ok: false, code: 'rate_limited' };

  const parsed = createListingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };
  if (!parsed.data.images.every((i) => ownsUploadPath(i.path, userId))) {
    return { ok: false, code: 'invalid' };
  }

  try {
    const listing = await createListing({ ownerId: userId, input: parsed.data });
    revalidateListingPages();
    // Fire-and-forget — flaky SMTP shouldn't block the publish flow.
    // We need the owner's name for the email, fetched alongside.
    const owner = await prisma.user.findUnique({
      where: { id: userId },
      select: { name: true },
    });
    void notifySubscribersOfNewListing({
      listingId: listing.id,
      listingTitle: listing.title,
      kind: listing.kind,
      ownerId: userId,
      ownerName: owner?.name ?? '',
    }).catch(() => {/* transport errors swallowed */});
    return { ok: true, id: listing.id };
  } catch {
    return { ok: false, code: 'error' };
  }
}

export async function updateListingAction(
  listingId: string,
  input: CreateListingInput,
): Promise<{ ok: true } | { ok: false; code: 'invalid' | 'forbidden' | 'error' }> {
  const userId = await requireSessionUserId().catch(() => null);
  if (!userId) return { ok: false, code: 'forbidden' };

  const parsed = createListingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };
  if (!parsed.data.images.every((i) => ownsUploadPath(i.path, userId))) {
    return { ok: false, code: 'invalid' };
  }
  // A failed snapshot read must not turn a working save into an error — it
  // just means we can't tell if the price dropped, so no email goes out.
  const before = await readPriceSnapshot(listingId).catch(() => null);
  try {
    await updateListing({ ownerId: userId, listingId, input: parsed.data });
    revalidateListingPages(listingId);
    // Fire-and-forget — flaky SMTP shouldn't block the edit flow.
    if (before) {
      void notifySubscribersOfPriceDrop({ listingId, before }).catch(() => {/* transport errors swallowed */});
    }
    return { ok: true };
  } catch (e) {
    if (e instanceof Error && e.message === 'forbidden') return { ok: false, code: 'forbidden' };
    return { ok: false, code: 'error' };
  }
}

// These two actions are invoked only via fire-and-forget <form action=...>.
// They intentionally throw on auth/service errors (rather than returning a
// structured { ok: false }): the caller ignores return values, so a silent
// failure would be invisible to the user — throwing bubbles to Next's error
// boundary where they at least see something went wrong.
export async function setListingStateAction(listingId: string, state: ListingState) {
  const userId = await requireSessionUserId();
  await setListingState({ ownerId: userId, listingId, state });
  revalidateListingPages(listingId);
}

export async function deleteListingAction(listingId: string) {
  const userId = await requireSessionUserId();
  await deleteListing({ ownerId: userId, listingId });
  redirect('/account');
}
