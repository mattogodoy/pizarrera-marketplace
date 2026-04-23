import { prisma } from '@/lib/db';
import type { ListingState } from '@prisma/client';

export type AdminListingState = ListingState | 'all';

// Admin-wide listings query: no state gate (we show hidden too), joins the
// owner so the admin can tell at a glance who posted it.
export function listAllListings(opts: { state?: AdminListingState } = {}) {
  const where =
    opts.state && opts.state !== 'all' ? { state: opts.state } : undefined;
  return prisma.listing.findMany({
    where,
    orderBy: [{ state: 'asc' }, { createdAt: 'desc' }],
    // Admin listings page renders a simple table (title / owner / state /
    // createdAt) — no images, no avatar. Minimal select avoids fetching a
    // listing_images row per listing.
    select: {
      id: true,
      title: true,
      state: true,
      createdAt: true,
      source: true,
      owner: { select: { id: true, name: true } },
    },
  });
}
