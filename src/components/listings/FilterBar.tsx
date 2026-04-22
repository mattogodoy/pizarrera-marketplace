'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { PRODUCT_CATEGORIES, SERVICE_CATEGORIES } from '@/features/listings/categories';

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
          defaultValue={params.get('q') ?? ''}
          placeholder={t('search')}
          className="flex-1 rounded-lg border border-text-muted/30 bg-surface px-4 py-3"
        />
        <button type="submit" className="rounded-lg bg-primary text-primary-fg px-4 py-3 font-semibold">
          🔍
        </button>
      </form>

      <div className="flex gap-2 text-sm">
        <button
          onClick={() => setParam('kind', null)}
          className={`rounded-full px-3 py-1 ${!kind ? 'bg-primary text-primary-fg' : 'bg-surface'}`}
        >
          {t('all')}
        </button>
        <button
          onClick={() => setParam('kind', 'product')}
          className={`rounded-full px-3 py-1 ${kind === 'product' ? 'bg-primary text-primary-fg' : 'bg-surface'}`}
        >
          {t('products')}
        </button>
        <button
          onClick={() => setParam('kind', 'service')}
          className={`rounded-full px-3 py-1 ${kind === 'service' ? 'bg-primary text-primary-fg' : 'bg-surface'}`}
        >
          {t('services')}
        </button>
      </div>

      {cats && (
        <div className="flex flex-wrap gap-2 text-xs">
          {cats.map((c) => (
            <button
              key={c}
              onClick={() => setParam('category', params.get('category') === c ? null : c)}
              className={`rounded-full px-3 py-1 ${
                params.get('category') === c ? 'bg-primary text-primary-fg' : 'bg-mint-soft text-primary'
              }`}
            >
              {tCat(c)}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <select
          defaultValue={params.get('sort') ?? 'newest'}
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
            defaultChecked={params.get('onlyFree') === '1'}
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
