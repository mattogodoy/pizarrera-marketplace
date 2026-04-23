import { describe, it, expect } from 'vitest';
import {
  createListingSchema,
  updateListingSchema,
  listingSearchSchema,
} from '@/features/listings/schema';

describe('createListingSchema', () => {
  const basePhoto = { path: 'uploads/2026/04/abc.webp', sortOrder: 0 };
  const baseProduct = {
    kind: 'product' as const,
    title: 'Bicicleta de montaña',
    description: 'Funciona bien, casi nueva.',
    category: 'TOOLS',
    priceCents: 12000,
    isFree: false,
    images: [basePhoto],
  };
  const baseService = {
    kind: 'service' as const,
    title: 'Arreglo jardines',
    description: 'Poda y mantenimiento general.',
    category: 'GARDENING',
    priceCents: null,
    isFree: false,
    images: [basePhoto],
  };

  it('accepts a valid product', () => {
    expect(createListingSchema.safeParse(baseProduct).success).toBe(true);
  });

  it('accepts a free product with priceCents = null', () => {
    expect(
      createListingSchema.safeParse({ ...baseProduct, priceCents: null, isFree: true }).success,
    ).toBe(true);
  });

  it('accepts a valid service', () => {
    expect(createListingSchema.safeParse(baseService).success).toBe(true);
  });

  it('rejects a service with a price', () => {
    const r = createListingSchema.safeParse({ ...baseService, priceCents: 1000 });
    expect(r.success).toBe(false);
  });

  it('rejects a free product that still has a price', () => {
    const r = createListingSchema.safeParse({ ...baseProduct, isFree: true });
    expect(r.success).toBe(false);
  });

  it('rejects a product with a service category', () => {
    const r = createListingSchema.safeParse({ ...baseProduct, category: 'GARDENING' });
    expect(r.success).toBe(false);
  });

  it('rejects zero images for a product', () => {
    const r = createListingSchema.safeParse({ ...baseProduct, images: [] });
    expect(r.success).toBe(false);
  });

  it('accepts zero images for a service', () => {
    const r = createListingSchema.safeParse({ ...baseService, images: [] });
    expect(r.success).toBe(true);
  });

  it('rejects too many images for a service (> 3)', () => {
    const tooMany = Array.from({ length: 4 }, (_, i) => ({ ...basePhoto, sortOrder: i }));
    const r = createListingSchema.safeParse({ ...baseService, images: tooMany });
    expect(r.success).toBe(false);
  });

  it('rejects too many images for a product (> 5)', () => {
    const tooMany = Array.from({ length: 6 }, (_, i) => ({ ...basePhoto, sortOrder: i }));
    const r = createListingSchema.safeParse({ ...baseProduct, images: tooMany });
    expect(r.success).toBe(false);
  });
});

describe('listingSearchSchema', () => {
  it('parses empty input', () => {
    const r = listingSearchSchema.safeParse({});
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.sort).toBe('newest');
  });

  it('coerces string price range into numbers', () => {
    const r = listingSearchSchema.safeParse({ minPrice: '100', maxPrice: '500' });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.minPrice).toBe(100);
      expect(r.data.maxPrice).toBe(500);
    }
  });
});
