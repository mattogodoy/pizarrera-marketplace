'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import {
  PRODUCT_CATEGORIES,
  SERVICE_CATEGORIES,
  type ListingKind,
} from '@/features/listings/categories';
import { MAX_IMAGES } from '@/features/listings/constants';
import { updateListingAction } from '@/features/listings/actions';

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
};

export function EditListingForm({ listing }: Props) {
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
  const [images, setImages] = useState(listing.images);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const maxImages = MAX_IMAGES[listing.kind];
  const cats = listing.kind === 'service' ? SERVICE_CATEGORIES : PRODUCT_CATEGORIES;
  const tCat = listing.kind === 'service' ? tCatSvc : tCatProd;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;
    setUploading(true);
    try {
      for (const f of files) {
        if (images.length >= maxImages) break;
        const form = new FormData();
        form.append('file', f);
        const r = await fetch('/api/uploads', { method: 'POST', body: form });
        if (!r.ok) throw new Error('upload_failed');
        const json = (await r.json()) as { path: string };
        setImages((prev) => [...prev, { path: json.path, sortOrder: prev.length }]);
      }
    } catch {
      setBanner(t('errors.uploadFailed'));
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    setSaving(true);
    setBanner(null);
    const base = {
      title, description, category, images,
    };
    const input = listing.kind === 'product'
      ? { kind: 'product' as const, ...base, priceCents: isFree ? null : priceCents, isFree }
      : { kind: 'service' as const, ...base, priceCents: null, isFree: false as const };
    const r = await updateListingAction(listing.id, input);
    setSaving(false);
    if (r.ok) router.push('/account');
    else setBanner(r.code === 'invalid' ? t('errors.invalid') : t('errors.error'));
  }

  return (
    <div className="flex flex-col gap-5">
      {banner && <p className="rounded-lg bg-red-50 text-red-800 text-sm p-3">{banner}</p>}

      <Field id="title" label={t('titleField.label')} hint={t('titleField.hint')}>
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
        <div className="grid grid-cols-3 gap-3">
          {images.map((img, i) => (
            <div key={img.path} className="relative aspect-square rounded-lg overflow-hidden bg-mint-soft">
              <Image src={`/${img.path}`} alt="" fill sizes="120px" className="object-cover" />
              <button
                type="button"
                onClick={() =>
                  setImages((prev) => prev.filter((_, idx) => idx !== i).map((img, idx) => ({ ...img, sortOrder: idx })))
                }
                className="absolute top-1 right-1 bg-surface/90 rounded-full px-2 py-0.5 text-xs"
              >
                {t('photos.remove')}
              </button>
            </div>
          ))}
          {images.length < maxImages && (
            <label className="aspect-square rounded-lg border-2 border-dashed border-text-muted/40 flex items-center justify-center cursor-pointer">
              <input type="file" accept="image/*" multiple className="hidden" onChange={handleFileChange} disabled={uploading} />
              <span className="text-sm text-text-muted text-center px-2">
                {uploading ? t('photos.uploading') : t('photos.add')}
              </span>
            </label>
          )}
        </div>
      </Field>

      <div className="flex justify-end gap-3">
        <Button variant="ghost" onClick={() => router.push('/account')}>
          {tAcc('cancel')}
        </Button>
        <Button onClick={save} disabled={saving}>
          {tAcc('save')}
        </Button>
      </div>
    </div>
  );
}
