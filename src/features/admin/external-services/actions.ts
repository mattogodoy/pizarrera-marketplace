'use server';

import type { ZodIssue } from 'zod';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import {
  createExternalService,
  updateExternalService,
  deleteExternalService,
} from './service';
import { externalServiceSchema, type ExternalServiceInput } from './schema';
import { requireAdminId } from '@/features/admin/shared';

// Flattens nested Zod issues to { "contact.email": "…", "title": "…" } so
// the form can render errors next to each input (including nested contact
// fields). First error per path wins.
function collectFieldErrors(issues: readonly ZodIssue[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.length === 0 ? '_root' : issue.path.join('.');
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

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
