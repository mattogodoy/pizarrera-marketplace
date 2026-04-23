import { revalidatePath } from 'next/cache';

// Canonical set of paths that can surface a listing. Every listing-touching
// mutation calls this so ad-hoc `revalidatePath` calls don't drift (past bug:
// admin-hide refreshed /, admin-update didn't, admin-delete only refreshed
// /listing/{id} — so deleted listings lingered on the grid).
export function revalidateListingPages(listingId?: string) {
  revalidatePath('/');
  revalidatePath('/products');
  revalidatePath('/services');
  revalidatePath('/account');
  if (listingId) revalidatePath(`/listing/${listingId}`);
}
