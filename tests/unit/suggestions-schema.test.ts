import { describe, it, expect } from 'vitest';
import { suggestionSchema } from '@/features/suggestions/schema';

describe('suggestionSchema', () => {
  it('accepts a valid suggestion', () => {
    const r = suggestionSchema.safeParse({
      name: 'Fontanero Paco',
      category: 'ELECTRICAL_PLUMBING',
      contact: '600111222',
      notes: 'Trabaja en la zona desde hace años.',
    });
    expect(r.success).toBe(true);
  });
  it('rejects missing name', () => {
    const r = suggestionSchema.safeParse({ name: '', category: 'CLEANING', contact: 'x', notes: 'y'.repeat(20) });
    expect(r.success).toBe(false);
  });
  it('rejects a product category', () => {
    const r = suggestionSchema.safeParse({ name: 'x', category: 'FURNITURE', contact: 'x', notes: 'y'.repeat(20) });
    expect(r.success).toBe(false);
  });
});
