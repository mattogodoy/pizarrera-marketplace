'use client';

import { useEffect, useReducer, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Image from 'next/image';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import {
  PRODUCT_CATEGORIES,
  SERVICE_CATEGORIES,
  type ListingKind,
} from '@/features/listings/categories';
import { MAX_IMAGES } from '@/features/listings/constants';
import { createListingAction } from '@/features/listings/actions';

const STEPS = ['kind', 'title', 'description', 'price', 'category', 'photos', 'review'] as const;
type Step = typeof STEPS[number];

type Draft = {
  kind: ListingKind;
  title: string;
  description: string;
  priceCents: number | null;
  isFree: boolean;
  category: string;
  images: { path: string; sortOrder: number }[];
};

const INITIAL: Draft = {
  kind: 'product',
  title: '',
  description: '',
  priceCents: null,
  isFree: false,
  category: 'OTHER',
  images: [],
};

type Action =
  | { type: 'set'; patch: Partial<Draft> }
  | { type: 'addImage'; path: string }
  | { type: 'removeImage'; index: number }
  | { type: 'reset' };

function reducer(state: Draft, a: Action): Draft {
  switch (a.type) {
    case 'set':
      return { ...state, ...a.patch };
    case 'addImage':
      return {
        ...state,
        images: [...state.images, { path: a.path, sortOrder: state.images.length }],
      };
    case 'removeImage':
      return {
        ...state,
        images: state.images.filter((_, i) => i !== a.index).map((img, i) => ({ ...img, sortOrder: i })),
      };
    case 'reset':
      return INITIAL;
  }
}

const STORAGE_KEY = 'pizarrera:new-listing:draft';

export function NewListingForm() {
  const t = useTranslations('listings.new');
  const tCatProd = useTranslations('categories.product');
  const tCatSvc = useTranslations('categories.service');
  const router = useRouter();

  const [stepIndex, setStepIndex] = useState(0);
  const [draft, dispatch] = useReducer(reducer, INITIAL);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Draft;
        dispatch({ type: 'set', patch: parsed });
      }
    } catch {/* ignore */}
  }, []);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(draft)); } catch {/* ignore */}
  }, [draft]);

  const step = STEPS[stepIndex]!;
  const maxImages = MAX_IMAGES[draft.kind];
  const tCat = draft.kind === 'service' ? tCatSvc : tCatProd;
  const cats = draft.kind === 'service' ? SERVICE_CATEGORIES : PRODUCT_CATEGORIES;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;
    setUploading(true);
    setBanner(null);
    try {
      for (const f of files) {
        if (draft.images.length >= maxImages) break;
        const form = new FormData();
        form.append('file', f);
        const r = await fetch('/api/uploads', { method: 'POST', body: form });
        if (!r.ok) throw new Error('upload_failed');
        const json = (await r.json()) as { path: string };
        dispatch({ type: 'addImage', path: json.path });
      }
    } catch {
      setBanner(t('errors.uploadFailed'));
    } finally {
      setUploading(false);
    }
  }

  function next() {
    setStepIndex((i) => Math.min(i + 1, STEPS.length - 1));
  }
  function back() {
    setStepIndex((i) => Math.max(i - 1, 0));
  }

  async function submit() {
    setSubmitting(true);
    setBanner(null);
    const base = {
      title: draft.title,
      description: draft.description,
      category: draft.category,
      images: draft.images,
    };
    const input = draft.kind === 'product'
      ? { kind: 'product' as const, ...base, priceCents: draft.isFree ? null : draft.priceCents, isFree: draft.isFree }
      : { kind: 'service' as const, ...base, priceCents: null, isFree: false as const };
    const r = await createListingAction(input);
    setSubmitting(false);
    if (r.ok) {
      try { localStorage.removeItem(STORAGE_KEY); } catch {/* ignore */}
      router.push(`/listing/${r.id}`);
    } else {
      setBanner(
        r.code === 'rate_limited'
          ? t('errors.rateLimited')
          : r.code === 'invalid'
            ? t('errors.invalid')
            : t('errors.error'),
      );
    }
  }

  return (
    <div>
      <p className="text-xs text-text-muted">{t('step', { n: stepIndex + 1, total: STEPS.length })}</p>
      <div className="h-1 bg-mint-soft mt-1 rounded-full">
        <div
          className="h-full bg-primary rounded-full"
          style={{ width: `${((stepIndex + 1) / STEPS.length) * 100}%` }}
        />
      </div>

      {banner && (
        <p className="mt-4 rounded-lg bg-red-50 text-red-800 text-sm p-3">{banner}</p>
      )}

      <div className="mt-6 min-h-[200px]">
        {step === 'kind' && (
          <div className="flex flex-col gap-4">
            <h2 className="text-xl font-bold">{t('kind.label')}</h2>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => dispatch({ type: 'set', patch: { kind: 'product', category: 'OTHER' } })}
                className={`rounded-2xl border p-6 text-left ${draft.kind === 'product' ? 'border-primary bg-mint-soft' : 'border-text-muted/30 bg-surface'}`}
              >
                <p className="font-semibold">{t('kind.product')}</p>
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: 'set', patch: { kind: 'service', category: 'OTHER', priceCents: null, isFree: false } })}
                className={`rounded-2xl border p-6 text-left ${draft.kind === 'service' ? 'border-primary bg-mint-soft' : 'border-text-muted/30 bg-surface'}`}
              >
                <p className="font-semibold">{t('kind.service')}</p>
              </button>
            </div>
          </div>
        )}

        {step === 'title' && (
          <Field id="title" label={t('titleField.label')} hint={t('titleField.hint')}>
            <Input
              id="title"
              value={draft.title}
              onChange={(e) => dispatch({ type: 'set', patch: { title: e.target.value } })}
              maxLength={120}
              autoFocus
            />
          </Field>
        )}

        {step === 'description' && (
          <Field id="description" label={t('description.label')} hint={t('description.hint')}>
            <textarea
              id="description"
              value={draft.description}
              onChange={(e) => dispatch({ type: 'set', patch: { description: e.target.value } })}
              maxLength={4000}
              rows={6}
              className="w-full rounded-lg border border-text-muted/30 bg-surface px-4 py-3 text-base"
              autoFocus
            />
          </Field>
        )}

        {step === 'price' && draft.kind === 'product' && (
          <div className="flex flex-col gap-4">
            <Field id="price" label={t('price.label')} hint={t('price.hintProduct')}>
              <div className="flex items-center gap-2">
                <span className="text-text-muted">€</span>
                <Input
                  id="price"
                  type="number"
                  min={0}
                  step={1}
                  disabled={draft.isFree}
                  value={draft.priceCents == null ? '' : String(Math.round(draft.priceCents / 100))}
                  onChange={(e) =>
                    dispatch({
                      type: 'set',
                      patch: {
                        priceCents: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) * 100,
                      },
                    })
                  }
                />
              </div>
            </Field>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.isFree}
                onChange={(e) =>
                  dispatch({
                    type: 'set',
                    patch: { isFree: e.target.checked, priceCents: e.target.checked ? null : draft.priceCents },
                  })
                }
              />
              <span>{t('price.free')}</span>
            </label>
          </div>
        )}

        {step === 'price' && draft.kind === 'service' && (
          <p className="text-sm text-text-muted">{t('price.hintProduct')}</p>
        )}

        {step === 'category' && (
          <Field id="category" label={t('category.label')} hint={t('category.hint')}>
            <div className="grid grid-cols-2 gap-2">
              {cats.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => dispatch({ type: 'set', patch: { category: c } })}
                  className={`rounded-lg border px-4 py-3 text-left ${
                    draft.category === c ? 'border-primary bg-mint-soft' : 'border-text-muted/30 bg-surface'
                  }`}
                >
                  {tCat(c)}
                </button>
              ))}
            </div>
          </Field>
        )}

        {step === 'photos' && (
          <div>
            <p className="text-sm text-text-muted mb-3">
              {draft.kind === 'product' ? t('photos.hintProduct') : t('photos.hintService')}
            </p>
            <div className="grid grid-cols-3 gap-3">
              {draft.images.map((img, i) => (
                <div key={img.path} className="relative aspect-square rounded-lg overflow-hidden bg-mint-soft">
                  <Image src={`/${img.path}`} alt="" fill sizes="120px" className="object-cover" />
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'removeImage', index: i })}
                    className="absolute top-1 right-1 bg-surface/90 rounded-full px-2 py-0.5 text-xs"
                  >
                    {t('photos.remove')}
                  </button>
                </div>
              ))}
              {draft.images.length < maxImages && (
                <label className="aspect-square rounded-lg border-2 border-dashed border-text-muted/40 flex items-center justify-center cursor-pointer">
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={handleFileChange}
                    disabled={uploading}
                  />
                  <span className="text-sm text-text-muted text-center px-2">
                    {uploading ? t('photos.uploading') : t('photos.add')}
                  </span>
                </label>
              )}
            </div>
          </div>
        )}

        {step === 'review' && (
          <div className="flex flex-col gap-3">
            <h2 className="text-xl font-bold">{t('review.title')}</h2>
            <dl className="text-sm space-y-1">
              <div><dt className="inline text-text-muted">{t('titleField.label')}: </dt><dd className="inline font-medium">{draft.title}</dd></div>
              <div><dt className="inline text-text-muted">{t('category.label')}: </dt><dd className="inline font-medium">{tCat(draft.category)}</dd></div>
              {draft.kind === 'product' && (
                <div>
                  <dt className="inline text-text-muted">{t('price.label')}: </dt>
                  <dd className="inline font-medium">
                    {draft.isFree ? t('price.free') : draft.priceCents != null ? `€${Math.round(draft.priceCents / 100)}` : '—'}
                  </dd>
                </div>
              )}
              <div><dt className="inline text-text-muted">{t('photos.label')}: </dt><dd className="inline font-medium">{draft.images.length}</dd></div>
            </dl>
          </div>
        )}
      </div>

      <div className="mt-8 flex justify-between">
        <Button variant="ghost" onClick={back} disabled={stepIndex === 0}>
          {t('nav.back')}
        </Button>
        {stepIndex < STEPS.length - 1 ? (
          <Button onClick={next}>{t('nav.next')}</Button>
        ) : (
          <Button onClick={submit} disabled={submitting}>
            {t('review.submit')}
          </Button>
        )}
      </div>
    </div>
  );
}
