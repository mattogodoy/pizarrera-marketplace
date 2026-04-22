import { prisma } from '@/lib/db';
import type { Listing, ListingState } from '@prisma/client';
import { createListingSchema, type CreateListingInput } from './schema';

async function assertOwnership(ownerId: string, listingId: string) {
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true, ownerId: true, kind: true },
  });
  if (!listing) throw new Error('not_found');
  if (listing.ownerId !== ownerId) throw new Error('forbidden');
  return listing;
}

export async function createListing(args: {
  ownerId: string;
  input: CreateListingInput;
}): Promise<Listing> {
  const input = createListingSchema.parse(args.input);
  return prisma.listing.create({
    data: {
      ownerId: args.ownerId,
      source: 'member',
      kind: input.kind,
      title: input.title,
      description: input.description,
      category: input.category,
      priceCents: input.kind === 'product' ? input.priceCents : null,
      isFree: input.kind === 'product' ? input.isFree : false,
      state: 'active',
      images: {
        createMany: {
          data: input.images.map((img) => ({ path: img.path, sortOrder: img.sortOrder })),
        },
      },
    },
  });
}

export async function updateListing(args: {
  ownerId: string;
  listingId: string;
  input: CreateListingInput;
}): Promise<Listing> {
  await assertOwnership(args.ownerId, args.listingId);
  const input = createListingSchema.parse(args.input);
  return prisma.$transaction(async (tx) => {
    await tx.listingImage.deleteMany({ where: { listingId: args.listingId } });
    const updated = await tx.listing.update({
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
            data: input.images.map((img) => ({ path: img.path, sortOrder: img.sortOrder })),
          },
        },
      },
    });
    return updated;
  });
}

export async function setListingState(args: {
  ownerId: string;
  listingId: string;
  state: ListingState;
}): Promise<Listing> {
  const current = await assertOwnership(args.ownerId, args.listingId);
  if (args.state === 'sold' && current.kind !== 'product') {
    throw new Error('sold_only_for_products');
  }
  return prisma.listing.update({
    where: { id: args.listingId },
    data: { state: args.state },
  });
}

export async function deleteListing(args: {
  ownerId: string;
  listingId: string;
}): Promise<void> {
  await assertOwnership(args.ownerId, args.listingId);
  await prisma.listing.delete({ where: { id: args.listingId } });
}
