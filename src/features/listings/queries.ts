import { prisma } from '@/lib/db';
import type { Prisma } from '@prisma/client';
import type { ListingSearch } from './schema';
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from './constants';

const LIST_INCLUDE = {
  images: { orderBy: { sortOrder: 'asc' } },
  owner: { select: { id: true, name: true, avatarPath: true } },
} satisfies Prisma.ListingInclude;

function buildWhere(opts: Partial<ListingSearch>): Prisma.ListingWhereInput {
  const where: Prisma.ListingWhereInput = {
    // Only `active` reaches the public board. A sold listing is as out of
    // circulation as a hidden one: its owner still sees it in the "Vendidas"
    // tab of /account and its direct link /listing/{id} still works (with the
    // "Vendido" badge), but it no longer takes up space in the grid.
    state: 'active',
  };
  if (opts.kind) where.kind = opts.kind;
  if (opts.category) where.category = opts.category;
  if (opts.onlyFree) where.isFree = true;
  if (typeof opts.minPrice === 'number') {
    where.priceCents = { ...(where.priceCents as object), gte: opts.minPrice };
  }
  if (typeof opts.maxPrice === 'number') {
    where.priceCents = { ...(where.priceCents as object), lte: opts.maxPrice };
  }
  if (opts.q) {
    where.OR = [
      { title: { contains: opts.q, mode: 'insensitive' } },
      { description: { contains: opts.q, mode: 'insensitive' } },
    ];
  }
  return where;
}

function buildOrderBy(sort: ListingSearch['sort'] = 'newest'): Prisma.ListingOrderByWithRelationInput[] {
  if (sort === 'priceAsc') return [{ priceCents: 'asc' }, { createdAt: 'desc' }];
  if (sort === 'priceDesc') return [{ priceCents: 'desc' }, { createdAt: 'desc' }];
  return [{ createdAt: 'desc' }];
}

export async function listListings(opts: Partial<ListingSearch> = {}, limit = DEFAULT_PAGE_SIZE) {
  return prisma.listing.findMany({
    where: buildWhere(opts),
    orderBy: buildOrderBy(opts.sort),
    include: LIST_INCLUDE,
    take: Math.min(Math.max(limit, 1), MAX_PAGE_SIZE),
  });
}

export async function searchListings(opts: Partial<ListingSearch> & { q?: string }, limit = DEFAULT_PAGE_SIZE) {
  return listListings(opts, limit);
}

export async function getListingById(id: string) {
  return prisma.listing.findUnique({
    where: { id },
    include: {
      images: { orderBy: { sortOrder: 'asc' } },
      owner: { select: { id: true, name: true, phone: true, email: true, address: true, status: true, avatarPath: true } },
    },
  });
}

export async function listOwnListings(ownerId: string) {
  return prisma.listing.findMany({
    where: { ownerId, state: { in: ['active', 'sold', 'hidden'] } },
    orderBy: [{ state: 'asc' }, { createdAt: 'desc' }],
    include: LIST_INCLUDE,
  });
}
