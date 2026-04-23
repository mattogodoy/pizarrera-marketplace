import { withAudit } from '@/lib/audit';
import { prisma } from '@/lib/db';
import type { Listing } from '@prisma/client';
import { createListingSchema, type CreateListingInput } from '@/features/listings/schema';

type Args = { adminId: string; listingId: string };

async function requireListing(tx: Parameters<Parameters<typeof withAudit>[1]>[0], listingId: string) {
  const before = await tx.listing.findUniqueOrThrow({
    where: { id: listingId },
    select: { id: true, title: true, kind: true, source: true, state: true, ownerId: true },
  });
  return before;
}

export async function adminHideListing({ adminId, listingId }: Args): Promise<Listing> {
  return withAudit(
    { adminId, action: 'edited_listing', targetType: 'listing', targetId: listingId },
    async (tx) => {
      const before = await requireListing(tx, listingId);
      const result = await tx.listing.update({
        where: { id: listingId },
        data: { state: 'hidden' },
      });
      return {
        result,
        snapshot: { title: before.title, field: 'state', before: before.state, after: 'hidden' },
      };
    },
  );
}

export async function adminUnhideListing({ adminId, listingId }: Args): Promise<Listing> {
  return withAudit(
    { adminId, action: 'edited_listing', targetType: 'listing', targetId: listingId },
    async (tx) => {
      const before = await requireListing(tx, listingId);
      const result = await tx.listing.update({
        where: { id: listingId },
        data: { state: 'active' },
      });
      return {
        result,
        snapshot: { title: before.title, field: 'state', before: before.state, after: 'active' },
      };
    },
  );
}

export async function adminDeleteListing({ adminId, listingId }: Args): Promise<void> {
  await withAudit(
    { adminId, action: 'deleted_listing', targetType: 'listing', targetId: listingId },
    async (tx) => {
      const before = await requireListing(tx, listingId);
      await tx.listing.delete({ where: { id: listingId } });
      return {
        result: undefined,
        snapshot: {
          title: before.title,
          kind: before.kind,
          source: before.source,
          ownerId: before.ownerId,
        },
      };
    },
  );
}

// Admin variant of updateListing (from features/listings/service.ts) without
// the ownership check. Validates against the same schema the owner flow uses.
// Restricted to source='member' listings — external services have their own
// admin edit path at /admin/external-services/[id]/edit.
export async function adminUpdateListing(args: {
  adminId: string;
  listingId: string;
  input: CreateListingInput;
}): Promise<Listing> {
  const input = createListingSchema.parse(args.input);
  const listing = await prisma.listing.findUnique({
    where: { id: args.listingId },
    select: { source: true },
  });
  if (!listing) throw new Error('not_found');
  if (listing.source !== 'member') throw new Error('not_member');

  return withAudit(
    { adminId: args.adminId, action: 'edited_listing', targetType: 'listing', targetId: args.listingId },
    async (tx) => {
      const before = await tx.listing.findUniqueOrThrow({
        where: { id: args.listingId },
        select: { title: true, category: true, priceCents: true, isFree: true },
      });
      await tx.listingImage.deleteMany({ where: { listingId: args.listingId } });
      const result = await tx.listing.update({
        where: { id: args.listingId },
        data: {
          kind: input.kind,
          title: input.title,
          description: input.description,
          category: input.category,
          priceCents: input.kind === 'product' ? input.priceCents : null,
          isFree: input.kind === 'product' ? input.isFree : false,
          images: {
            createMany: {
              data: input.images.map((img, i) => ({ path: img.path, sortOrder: i })),
            },
          },
        },
      });
      return {
        result,
        snapshot: {
          before: { title: before.title, category: before.category, priceCents: before.priceCents, isFree: before.isFree },
          after: { title: result.title, category: result.category, priceCents: result.priceCents, isFree: result.isFree },
        },
      };
    },
  );
}
