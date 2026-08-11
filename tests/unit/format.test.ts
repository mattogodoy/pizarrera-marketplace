import { describe, it, expect } from 'vitest';
import { formatPriceEur } from '@/lib/format';

describe('formatPriceEur', () => {
  it('renders whole euros with a euro sign', () => {
    const out = formatPriceEur(12000);
    expect(out).toMatch(/120/);
    expect(out).toMatch(/€/);
  });

  it('rounds away the decimals so prices read cleanly', () => {
    expect(formatPriceEur(12050)).toMatch(/121|120/);
    expect(formatPriceEur(12050)).not.toMatch(/[.,]\d\d\s*€/);
  });

  it('renders zero', () => {
    expect(formatPriceEur(0)).toMatch(/0/);
  });
});
