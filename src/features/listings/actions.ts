'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { auth } from '@/lib/auth';
import { limiters } from '@/lib/rate-limit';
import {
  createListing,
  updateListing,
  setListingState,
  deleteListing,
} from './service';
import { createListingSchema, type CreateListingInput } from './schema';
import type { ListingState } from '@prisma/client';

// The auth.ts session callback zeroes `session.user.id` for users whose
// row is missing or not approved — so a truthy id means "currently approved".
async function requireSessionUserId(): Promise<string> {
  const session = await auth();
  if (!session?.user?.id) throw new Error('unauthorized');
  return session.user.id;
}

export async function createListingAction(
  input: CreateListingInput,
): Promise<{ ok: true; id: string } | { ok: false; code: 'invalid' | 'rate_limited' | 'error' }> {
  const userId = await requireSessionUserId().catch(() => null);
  if (!userId) return { ok: false, code: 'error' };

  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
  const gate = limiters.createListing.check(`${userId}:${ip}`);
  if (!gate.allowed) return { ok: false, code: 'rate_limited' };

  const parsed = createListingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };

  try {
    const listing = await createListing({ ownerId: userId, input: parsed.data });
    revalidatePath('/');
    revalidatePath('/products');
    revalidatePath('/services');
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
  try {
    await updateListing({ ownerId: userId, listingId, input: parsed.data });
    revalidatePath('/');
    revalidatePath(`/listing/${listingId}`);
    revalidatePath('/account');
    return { ok: true };
  } catch (e) {
    if (e instanceof Error && e.message === 'forbidden') return { ok: false, code: 'forbidden' };
    return { ok: false, code: 'error' };
  }
}

export async function setListingStateAction(listingId: string, state: ListingState) {
  const userId = await requireSessionUserId();
  await setListingState({ ownerId: userId, listingId, state });
  revalidatePath(`/listing/${listingId}`);
  revalidatePath('/account');
  revalidatePath('/');
}

export async function deleteListingAction(listingId: string) {
  const userId = await requireSessionUserId();
  await deleteListing({ ownerId: userId, listingId });
  redirect('/account');
}
