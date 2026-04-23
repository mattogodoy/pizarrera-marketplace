'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { PRODUCT_CATEGORIES, SERVICE_CATEGORIES } from '@/features/listings/categories';
import { ChipButton, ChipLink } from '@/components/ui/Chip';

type Props = { activeKind?: 'product' | 'service' };

export function FilterBar({ activeKind }: Props) {
  const t = useTranslations('listings.filters');
  const tCatProd = useTranslations('categories.product');
  const tCatSvc = useTranslations('categories.service');
  const router = useRouter();
  const params = useSearchParams();
  const [, startTransition] = useTransition();

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params);
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
    startTransition(() => router.push(`?${next.toString()}`));
  }

  const kind = activeKind ?? (params.get('kind') as 'product' | 'service' | null) ?? null;
  const cats = kind === 'service' ? SERVICE_CATEGORIES : kind === 'product' ? PRODUCT_CATEGORIES : null;
  const tCat = kind === 'service' ? tCatSvc : tCatProd;

  // Kind chips are route-level, not query-level: `/products` and `/services`
  // hard-lock the `kind` so a bare `?kind=` change wouldn't do anything on
  // those pages. Preserve the kind-neutral filters (q, sort); drop the
  // kind-specific ones (category, onlyFree) because their value sets differ.
  function kindHref(target: 'all' | 'product' | 'service'): string {
    const carry = new URLSearchParams();
    const q = params.get('q');
    const sort = params.get('sort');
    if (q) carry.set('q', q);
    if (sort && sort !== 'newest') carry.set('sort', sort);
    const qs = carry.toString();
    const base = target === 'all' ? '/' : target === 'product' ? '/products' : '/services';
    return qs ? `${base}?${qs}` : base;
  }

  return (
    <div className="flex flex-col gap-3">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const q = new FormData(e.currentTarget).get('q')?.toString() ?? '';
          setParam('q', q);
        }}
      >
        <input
          name="q"
          key={params.get('q') ?? ''}
          defaultValue={params.get('q') ?? ''}
          placeholder={t('search')}
          className="flex-1 rounded-lg border border-text-muted/30 bg-surface px-4 py-3"
        />
        <button
          type="submit"
          aria-label={t('search')}
          className="rounded-lg bg-primary text-primary-fg px-4 py-3 font-semibold"
        >
          🔍
        </button>
      </form>

      <div className="flex flex-wrap gap-2">
        <ChipLink href={kindHref('all')} active={!kind}>{t('all')}</ChipLink>
        <ChipLink href={kindHref('product')} active={kind === 'product'}>{t('products')}</ChipLink>
        <ChipLink href={kindHref('service')} active={kind === 'service'}>{t('services')}</ChipLink>
      </div>

      {cats && (
        <div className="flex flex-wrap gap-2">
          {cats.map((c) => {
            const active = params.get('category') === c;
            return (
              <ChipButton
                key={c}
                active={active}
                tone="neutral"
                onClick={() => setParam('category', active ? null : c)}
              >
                {tCat(c)}
              </ChipButton>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <select
          value={params.get('sort') ?? 'newest'}
          onChange={(e) => setParam('sort', e.target.value)}
          className="rounded-lg border border-text-muted/30 bg-surface px-3 py-2"
        >
          <option value="newest">{t('sortNewest')}</option>
          <option value="priceAsc">{t('sortPriceAsc')}</option>
          <option value="priceDesc">{t('sortPriceDesc')}</option>
        </select>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={params.get('onlyFree') === '1'}
            onChange={(e) => setParam('onlyFree', e.target.checked ? '1' : null)}
          />
          {t('onlyFree')}
        </label>
        {[...params.keys()].length > 0 && (
          <button
            onClick={() => startTransition(() => router.push('?'))}
            className="text-text-muted hover:text-primary"
          >
            {t('clear')}
          </button>
        )}
      </div>
    </div>
  );
}
