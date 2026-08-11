import { describe, it, expect } from 'vitest';
import {
  effectivePriceCents,
  shouldNotifyPriceDrop,
} from '@/features/listings/notifications';

const priced = (cents: number) => ({ priceCents: cents, isFree: false });
const free = { priceCents: null, isFree: true };
const noPrice = { priceCents: null, isFree: false };
const asActiveProduct = <T extends object>(snap: T) =>
  ({ ...snap, kind: 'product' as const, state: 'active' as const });

describe('effectivePriceCents', () => {
  it('treats a free listing as zero', () => {
    expect(effectivePriceCents(free)).toBe(0);
  });

  it('returns the price in cents when one is set', () => {
    expect(effectivePriceCents(priced(8000))).toBe(8000);
  });

  it('returns null when there is no comparable price', () => {
    expect(effectivePriceCents(noPrice)).toBeNull();
  });
});

describe('shouldNotifyPriceDrop', () => {
  it('notifies on a straight price drop', () => {
    expect(shouldNotifyPriceDrop(priced(10000), asActiveProduct(priced(8000)))).toBe(true);
  });

  it('notifies when a priced product becomes free', () => {
    expect(shouldNotifyPriceDrop(priced(10000), asActiveProduct(free))).toBe(true);
  });

  it('stays quiet on a price increase', () => {
    expect(shouldNotifyPriceDrop(priced(8000), asActiveProduct(priced(10000)))).toBe(false);
  });

  it('stays quiet when the price does not change', () => {
    expect(shouldNotifyPriceDrop(priced(10000), asActiveProduct(priced(10000)))).toBe(false);
  });

  it('stays quiet when a free listing gains a price', () => {
    expect(shouldNotifyPriceDrop(free, asActiveProduct(priced(10000)))).toBe(false);
  });

  it('stays quiet when a free listing stays free', () => {
    expect(shouldNotifyPriceDrop(free, asActiveProduct(free))).toBe(false);
  });

  it('stays quiet when there was no price to compare against', () => {
    expect(shouldNotifyPriceDrop(noPrice, asActiveProduct(priced(8000)))).toBe(false);
  });

  it('stays quiet when the price is removed', () => {
    expect(shouldNotifyPriceDrop(priced(10000), asActiveProduct(noPrice))).toBe(false);
  });

  it('stays quiet when the listing became a service', () => {
    // A real price drop (10000 -> 8000) so only the kind check can be what
    // stops this — an `after` with no price would pass even if that check
    // were deleted, since the null-price guard would catch it instead.
    expect(
      shouldNotifyPriceDrop(priced(10000), { ...priced(8000), kind: 'service', state: 'active' }),
    ).toBe(false);
  });

  it('stays quiet when the listing is no longer on show', () => {
    expect(
      shouldNotifyPriceDrop(priced(10000), { ...priced(8000), kind: 'product', state: 'hidden' }),
    ).toBe(false);
    expect(
      shouldNotifyPriceDrop(priced(10000), { ...priced(8000), kind: 'product', state: 'sold' }),
    ).toBe(false);
  });
});
