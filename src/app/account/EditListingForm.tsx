'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { PhotoUploader, type Photo } from '@/components/listings/PhotoUploader';
import {
  PRODUCT_CATEGORIES,
  SERVICE_CATEGORIES,
  type ListingKind,
} from '@/features/listings/categories';
import { MAX_IMAGES } from '@/features/listings/constants';
import { updateListingAction } from '@/features/listings/actions';
import type { CreateListingInput } from '@/features/listings/schema';

type UpdateAction = (
  listingId: string,
  input: CreateListingInput,
) => Promise<
  | { ok: true }
  | { ok: false; code: 'invalid' | 'forbidden' | 'error'; fieldErrors?: Record<string, string> }
>;

type Props = {
  listing: {
    id: string;
    kind: ListingKind;
    title: string;
    description: string;
    priceCents: number | null;
    isFree: boolean;
    category: string;
    images: { path: string; sortOrder: number }[];
  };
  // Which server action handles the save. Defaults to the owner flow;
  // the admin edit page passes adminUpdateListingAction to bypass the
  // ownership check.
  action?: UpdateAction;
  // Where to go on success. Default: back to /account (owner view).
  redirectTo?: string;
};

export function EditListingForm({ listing, action, redirectTo }: Props) {
  const submitAction: UpdateAction = action ?? updateListingAction;
  const successPath = redirectTo ?? '/account';
  const t = useTranslations('listings.new');
  const tAcc = useTranslations('listings.account.edit');
  const tCatProd = useTranslations('categories.product');
  const tCatSvc = useTranslations('categories.service');
  const router = useRouter();

  const [title, setTitle] = useState(listing.title);
  const [description, setDescription] = useState(listing.description);
  const [priceCents, setPriceCents] = useState<number | null>(listing.priceCents);
  const [isFree, setIsFree] = useState(listing.isFree);
  const [category, setCategory] = useState(listing.category);
  const [images, setImages] = useState<Photo[]>(listing.images);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const maxImages = MAX_IMAGES[listing.kind];
  const cats = listing.kind === 'service' ? SERVICE_CATEGORIES : PRODUCT_CATEGORIES;
  const tCat = listing.kind === 'service' ? tCatSvc : tCatProd;

  async function save() {
    setSaving(true);
    setBanner(null);
    const base = {
      title, description, category, images,
    };
    const input = listing.kind === 'product'
      ? { kind: 'product' as const, ...base, priceCents: isFree ? null : priceCents, isFree }
      : { kind: 'service' as const, ...base, priceCents: null, isFree: false as const };
    const r = await submitAction(listing.id, input);
    setSaving(false);
    if (r.ok) router.push(successPath);
    else setBanner(r.code === 'invalid' ? t('errors.invalid') : t('errors.error'));
  }

  return (
    <div className="flex flex-col gap-5">
      {banner && <Banner>{banner}</Banner>}

      <Field
        id="title"
        label={t('titleField.label')}
        hint={listing.kind === 'product' ? t('titleField.hintProduct') : t('titleField.hintService')}
      >
        <Input id="title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
      </Field>

      <Field id="description" label={t('description.label')} hint={t('description.hint')}>
        <textarea
          id="description"
          value={description}
          maxLength={4000}
          rows={6}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full rounded-lg border border-text-muted/30 bg-surface px-4 py-3 text-base"
        />
      </Field>

      {listing.kind === 'product' && (
        <>
          <Field id="price" label={t('price.label')} hint={t('price.hintProduct')}>
            <div className="flex items-center gap-2">
              <span className="text-text-muted">€</span>
              <Input
                id="price"
                type="number"
                min={0}
                step={1}
                disabled={isFree}
                value={priceCents == null ? '' : String(Math.round(priceCents / 100))}
                onChange={(e) => setPriceCents(e.target.value === '' ? null : Math.max(0, Number(e.target.value)) * 100)}
              />
            </div>
          </Field>
          <label className="inline-flex items-center gap-2">
            <input
              type="checkbox"
              checked={isFree}
              onChange={(e) => {
                setIsFree(e.target.checked);
                if (e.target.checked) setPriceCents(null);
              }}
            />
            <span>{t('price.free')}</span>
          </label>
        </>
      )}

      <Field id="category" label={t('category.label')} hint={t('category.hint')}>
        <div className="grid grid-cols-2 gap-2">
          {cats.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`rounded-lg border px-4 py-3 text-left ${
                category === c ? 'border-primary bg-mint-soft' : 'border-text-muted/30 bg-surface'
              }`}
            >
              {tCat(c)}
            </button>
          ))}
        </div>
      </Field>

      <Field id="photos" label={t('photos.label')} hint={listing.kind === 'product' ? t('photos.hintProduct') : t('photos.hintService')}>
        <PhotoUploader photos={images} maxImages={maxImages} onChange={setImages} />
      </Field>

      <div className="flex justify-end gap-3">
        <Button variant="ghost" onClick={() => router.push(successPath)}>
          {tAcc('cancel')}
        </Button>
        <Button onClick={save} disabled={saving}>
          {tAcc('save')}
        </Button>
      </div>
    </div>
  );
}
