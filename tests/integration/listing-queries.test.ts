import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/db';
import { createListing } from '@/features/listings/service';
import { listListings, getListingById, searchListings } from '@/features/listings/queries';

async function makeUser(email = `u+${Math.random()}@a.a`) {
  return prisma.user.create({
    data: { email, passwordHash: 'x', name: 'U', phone: '1', status: 'approved' },
  });
}

const baseProduct = {
  kind: 'product' as const,
  description: 'Descripción larga de prueba.',
  category: 'TOOLS',
  priceCents: 0,
  isFree: false,
  images: [{ path: 'uploads/2026/04/a.webp', sortOrder: 0 }],
};

describe('listing queries', () => {
  beforeEach(async () => {
    await prisma.listingImage.deleteMany();
    await prisma.listing.deleteMany();
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('lists active listings newest first by default', async () => {
    const u = await makeUser();
    await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Bicicleta vieja', priceCents: 50 } });
    const later = await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Bicicleta nueva', priceCents: 100 } });
    const rows = await listListings({});
    expect(rows[0]!.id).toBe(later.id);
  });

  it('filters by kind and category', async () => {
    const u = await makeUser();
    await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Martillo', priceCents: 100 } });
    await createListing({
      ownerId: u.id,
      input: {
        kind: 'service',
        title: 'Jardinería',
        description: 'Poda semanal de plantas.',
        category: 'GARDENING',
        priceCents: null,
        isFree: false,
        images: [{ path: 'uploads/2026/04/s.webp', sortOrder: 0 }],
      },
    });
    const services = await listListings({ kind: 'service' });
    expect(services.every((l) => l.kind === 'service')).toBe(true);
    const gardening = await listListings({ kind: 'service', category: 'GARDENING' });
    expect(gardening.length).toBe(1);
  });

  it('sorts by price asc / desc', async () => {
    const u = await makeUser();
    await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Mid', priceCents: 500 } });
    await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Cheap', priceCents: 100 } });
    await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Pricey', priceCents: 5000 } });
    const asc = await listListings({ sort: 'priceAsc' });
    expect(asc.map((l) => l.title)).toEqual(['Cheap', 'Mid', 'Pricey']);
    const desc = await listListings({ sort: 'priceDesc' });
    expect(desc.map((l) => l.title)).toEqual(['Pricey', 'Mid', 'Cheap']);
  });

  it('searches title and description case-insensitively', async () => {
    const u = await makeUser();
    await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Bicicleta azul', priceCents: 100 } });
    await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Martillo', priceCents: 100 } });
    const results = await searchListings({ q: 'BICI' });
    expect(results.length).toBe(1);
    expect(results[0]!.title).toBe('Bicicleta azul');
  });

  it('getListingById returns images sorted', async () => {
    const u = await makeUser();
    const created = await createListing({
      ownerId: u.id,
      input: {
        ...baseProduct,
        title: 'Mesa',
        priceCents: 100,
        images: [
          { path: 'uploads/2026/04/z.webp', sortOrder: 2 },
          { path: 'uploads/2026/04/a.webp', sortOrder: 0 },
          { path: 'uploads/2026/04/m.webp', sortOrder: 1 },
        ],
      },
    });
    const r = await getListingById(created.id);
    expect(r?.images.map((i) => i.path)).toEqual([
      'uploads/2026/04/a.webp',
      'uploads/2026/04/m.webp',
      'uploads/2026/04/z.webp',
    ]);
  });

  it('excludes sold and hidden listings from the public list', async () => {
    const u = await makeUser();
    const active = await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Visible', priceCents: 100 } });
    const sold = await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Vendida', priceCents: 100 } });
    const hidden = await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Oculta', priceCents: 100 } });
    await prisma.listing.update({ where: { id: sold.id }, data: { state: 'sold' } });
    await prisma.listing.update({ where: { id: hidden.id }, data: { state: 'hidden' } });
    const rows = await listListings({});
    expect(rows.map((r) => r.id)).toEqual([active.id]);
  });

  it('excludes sold listings from search results too', async () => {
    const u = await makeUser();
    const sold = await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Bicicleta vendida', priceCents: 100 } });
    await prisma.listing.update({ where: { id: sold.id }, data: { state: 'sold' } });
    expect(await searchListings({ q: 'Bicicleta' })).toEqual([]);
  });

  it('keeps a sold listing reachable by direct link', async () => {
    const u = await makeUser();
    const created = await createListing({ ownerId: u.id, input: { ...baseProduct, title: 'Mesa vendida', priceCents: 100 } });
    await prisma.listing.update({ where: { id: created.id }, data: { state: 'sold' } });
    const row = await getListingById(created.id);
    expect(row?.state).toBe('sold');
    expect(row?.title).toBe('Mesa vendida');
  });
});
