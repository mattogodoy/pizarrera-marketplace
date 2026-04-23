'use server';

import type { ZodIssue } from 'zod';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import {
  adminHideListing,
  adminUnhideListing,
  adminDeleteListing,
  adminUpdateListing,
} from './service';
import { createListingSchema, type CreateListingInput } from '@/features/listings/schema';
import { requireAdminId } from '@/features/admin/shared';

function collectFieldErrors(issues: readonly ZodIssue[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.length === 0 ? '_root' : issue.path.join('.');
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

export async function adminHideListingAction(listingId: string) {
  const adminId = await requireAdminId();
  await adminHideListing({ adminId, listingId });
  revalidatePath(`/listing/${listingId}`);
  revalidatePath('/');
  revalidatePath('/products');
  revalidatePath('/services');
}

export async function adminUnhideListingAction(listingId: string) {
  const adminId = await requireAdminId();
  await adminUnhideListing({ adminId, listingId });
  revalidatePath(`/listing/${listingId}`);
  revalidatePath('/');
  revalidatePath('/products');
  revalidatePath('/services');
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
  try {
    await adminUpdateListing({ adminId, listingId, input: parsed.data });
    revalidatePath(`/listing/${listingId}`);
    revalidatePath('/');
    return { ok: true };
  } catch {
    return { ok: false, code: 'error' };
  }
}
