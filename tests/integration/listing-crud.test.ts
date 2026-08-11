import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/db';
import {
  createListing,
  updateListing,
  setListingState,
  deleteListing,
} from '@/features/listings/service';
import { listListings } from '@/features/listings/queries';

async function makeUser() {
  return prisma.user.create({
    data: { email: `u+${Math.random()}@a.a`, passwordHash: 'x', name: 'U', phone: '1', status: 'approved' },
  });
}

const baseProduct = {
  kind: 'product' as const,
  title: 'Bicicleta',
  description: 'Funciona bien.',
  category: 'TOOLS',
  priceCents: 12000,
  isFree: false,
  images: [{ path: 'uploads/2026/04/a.webp', sortOrder: 0 }],
};

describe('listing service', () => {
  beforeEach(async () => {
    await prisma.listingImage.deleteMany();
    await prisma.listing.deleteMany();
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('creates a product with images', async () => {
    const u = await makeUser();
    const r = await createListing({ ownerId: u.id, input: baseProduct });
    expect(r.kind).toBe('product');
    expect(r.state).toBe('active');
    const imgs = await prisma.listingImage.findMany({ where: { listingId: r.id } });
    expect(imgs.length).toBe(1);
  });

  it('updates a listing and replaces images', async () => {
    const u = await makeUser();
    const created = await createListing({ ownerId: u.id, input: baseProduct });
    const updated = await updateListing({
      ownerId: u.id,
      listingId: created.id,
      input: {
        ...baseProduct,
        title: 'Bicicleta editada',
        images: [
          { path: 'uploads/2026/04/b.webp', sortOrder: 0 },
          { path: 'uploads/2026/04/c.webp', sortOrder: 1 },
        ],
      },
    });
    expect(updated.title).toBe('Bicicleta editada');
    const imgs = await prisma.listingImage.findMany({ where: { listingId: created.id }, orderBy: { sortOrder: 'asc' } });
    expect(imgs.map((i) => i.path)).toEqual(['uploads/2026/04/b.webp', 'uploads/2026/04/c.webp']);
  });

  it('refuses to update a listing that is not yours', async () => {
    const a = await makeUser();
    const b = await makeUser();
    const created = await createListing({ ownerId: a.id, input: baseProduct });
    await expect(
      updateListing({ ownerId: b.id, listingId: created.id, input: baseProduct }),
    ).rejects.toThrow();
  });

  it('marks a product sold, hides it, and rejects sold on services', async () => {
    const u = await makeUser();
    const p = await createListing({ ownerId: u.id, input: baseProduct });
    await setListingState({ ownerId: u.id, listingId: p.id, state: 'sold' });
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: p.id } })).state).toBe('sold');
    await setListingState({ ownerId: u.id, listingId: p.id, state: 'hidden' });
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: p.id } })).state).toBe('hidden');

    const service = await createListing({
      ownerId: u.id,
      input: {
        kind: 'service',
        title: 'Jardinería',
        description: 'Poda de árboles y arbustos.',
        category: 'GARDENING',
        priceCents: null,
        isFree: false,
        images: [{ path: 'uploads/2026/04/s.webp', sortOrder: 0 }],
      },
    });
    await expect(
      setListingState({ ownerId: u.id, listingId: service.id, state: 'sold' }),
    ).rejects.toThrow();
  });

  it('republishing a sold product puts it back on the public board', async () => {
    const u = await makeUser();
    const p = await createListing({ ownerId: u.id, input: baseProduct });

    await setListingState({ ownerId: u.id, listingId: p.id, state: 'sold' });
    expect((await listListings({})).map((l) => l.id)).toEqual([]);

    await setListingState({ ownerId: u.id, listingId: p.id, state: 'active' });
    expect((await listListings({})).map((l) => l.id)).toEqual([p.id]);
  });

  it('deletes a listing and cascades images', async () => {
    const u = await makeUser();
    const p = await createListing({ ownerId: u.id, input: baseProduct });
    await deleteListing({ ownerId: u.id, listingId: p.id });
    expect(await prisma.listing.count()).toBe(0);
    expect(await prisma.listingImage.count()).toBe(0);
  });

  it('refuses to delete a listing that is not yours', async () => {
    const a = await makeUser();
    const b = await makeUser();
    const created = await createListing({ ownerId: a.id, input: baseProduct });
    await expect(
      deleteListing({ ownerId: b.id, listingId: created.id }),
    ).rejects.toThrow();
    expect(await prisma.listing.count()).toBe(1);
  });
});
