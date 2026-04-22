import { describe, it, expect } from 'vitest';
import { externalServiceSchema } from '@/features/admin/external-services/schema';

describe('externalServiceSchema', () => {
  const basePhoto = { path: 'uploads/2026/04/x.webp', sortOrder: 0 };
  const base = {
    title: 'Fontanería El Pino',
    description: 'Servicios de fontanería en la zona.',
    category: 'ELECTRICAL_PLUMBING',
    images: [basePhoto],
    contact: {
      name: 'Juan Pérez',
      phone: '600111222',
      email: 'juan@example.com',
      url: 'https://example.com',
    },
  };

  it('accepts a full valid record', () => {
    expect(externalServiceSchema.safeParse(base).success).toBe(true);
  });

  it('requires at least one contact channel (phone OR email OR url)', () => {
    const r = externalServiceSchema.safeParse({
      ...base,
      contact: { name: 'Juan Pérez', phone: '', email: '', url: '' },
    });
    expect(r.success).toBe(false);
  });

  it('accepts a record with only phone', () => {
    const r = externalServiceSchema.safeParse({
      ...base,
      contact: { name: 'Juan Pérez', phone: '600111222', email: '', url: '' },
    });
    expect(r.success).toBe(true);
  });

  it('rejects a product category', () => {
    const r = externalServiceSchema.safeParse({ ...base, category: 'FURNITURE' });
    expect(r.success).toBe(false);
  });

  it('rejects zero images', () => {
    expect(externalServiceSchema.safeParse({ ...base, images: [] }).success).toBe(false);
  });

  it('rejects more than 3 images', () => {
    const imgs = Array.from({ length: 4 }, (_, i) => ({ ...basePhoto, sortOrder: i }));
    expect(externalServiceSchema.safeParse({ ...base, images: imgs }).success).toBe(false);
  });
});
