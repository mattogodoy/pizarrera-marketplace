import { describe, it, expect } from 'vitest';
import {
  PRODUCT_CATEGORIES,
  SERVICE_CATEGORIES,
  isValidCategoryForKind,
} from '@/features/listings/categories';

describe('categories', () => {
  it('product list includes OTHER and is non-empty', () => {
    expect(PRODUCT_CATEGORIES).toContain('OTHER');
    expect(PRODUCT_CATEGORIES.length).toBeGreaterThan(3);
  });

  it('service list includes OTHER', () => {
    expect(SERVICE_CATEGORIES).toContain('OTHER');
  });

  it('validates category belongs to the right kind', () => {
    expect(isValidCategoryForKind('FURNITURE', 'product')).toBe(true);
    expect(isValidCategoryForKind('FURNITURE', 'service')).toBe(false);
    expect(isValidCategoryForKind('GARDENING', 'service')).toBe(true);
    expect(isValidCategoryForKind('GARDENING', 'product')).toBe(false);
    expect(isValidCategoryForKind('UNKNOWN', 'product')).toBe(false);
  });
});
