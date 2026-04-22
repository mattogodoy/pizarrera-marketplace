import { describe, it, expect } from 'vitest';
import { reportSchema } from '@/features/reports/schema';

describe('reportSchema', () => {
  it('accepts a valid report', () => {
    expect(
      reportSchema.safeParse({
        listingId: 'some-id',
        reason: 'spam',
        notes: 'Detalles',
      }).success,
    ).toBe(true);
  });

  it('rejects an empty reason', () => {
    expect(
      reportSchema.safeParse({ listingId: 'some-id', reason: '', notes: '' }).success,
    ).toBe(false);
  });
});
