'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { PhotoUploader, type Photo } from '@/components/listings/PhotoUploader';
import { SERVICE_CATEGORIES } from '@/features/listings/categories';
import { MAX_IMAGES } from '@/features/listings/constants';
import {
  createExternalServiceAction,
  updateExternalServiceAction,
  deleteExternalServiceAction,
} from '@/features/admin/external-services/actions';

type Initial = {
  id?: string;
  title: string;
  description: string;
  category: string;
  images: Photo[];
  contact: { name: string; phone: string; email: string; url: string };
};

export function ExternalServiceForm({ initial, mode }: { initial: Initial; mode: 'create' | 'edit' }) {
  const t = useTranslations('admin.externalServices.form');
  const tCat = useTranslations('categories.service');
  const router = useRouter();

  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [category, setCategory] = useState(initial.category);
  const [images, setImages] = useState<Photo[]>(initial.images);
  const [name, setName] = useState(initial.contact.name);
  const [phone, setPhone] = useState(initial.contact.phone);
  const [email, setEmail] = useState(initial.contact.email);
  const [url, setUrl] = useState(initial.contact.url);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [, startTransition] = useTransition();

  function applyResult(r: Awaited<ReturnType<typeof createExternalServiceAction>> | { ok: true } | { ok: false; code: 'invalid' | 'forbidden' | 'error'; fieldErrors?: Record<string, string> }) {
    if (r.ok) {
      router.push('/admin/external-services');
      return;
    }
    setBanner(t(`errors.${r.code}`));
    setFieldErrors(r.fieldErrors ?? {});
  }

  function submit() {
    setBanner(null);
    setFieldErrors({});
    setSaving(true);
    startTransition(async () => {
      const payload = {
        title, description, category, images,
        contact: { name, phone, email, url },
      };
      if (mode === 'create') {
        const r = await createExternalServiceAction(payload);
        setSaving(false);
        applyResult(r);
      } else if (initial.id) {
        const r = await updateExternalServiceAction(initial.id, payload);
        setSaving(false);
        applyResult(r);
      }
    });
  }

  return (
    <div className="flex flex-col gap-5">
      {banner && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{banner}</p>}

      <Field id="title" label={t('title')} hint={t('titleHint')} error={fieldErrors['title']}>
        <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required />
      </Field>
      <Field id="description" label={t('description')} error={fieldErrors['description']}>
        <textarea
          id="description"
          value={description}
          maxLength={4000}
          rows={6}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full rounded-lg border border-text-muted/30 bg-surface px-4 py-3 text-base"
        />
      </Field>
      <Field id="category" label={t('category')} hint={t('categoryHint')} error={fieldErrors['category']}>
        <div className="grid grid-cols-2 gap-2">
          {SERVICE_CATEGORIES.map((c) => (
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

      <section className="rounded-2xl bg-surface p-4 shadow-sm">
        <h2 className="text-lg font-semibold mb-3">{t('contact')}</h2>
        <p className="mb-3 text-sm text-text-muted">{t('contactHint')}</p>
        {fieldErrors['contact'] && (
          <p className="mb-3 rounded-lg bg-red-50 p-2 text-sm text-red-800">{fieldErrors['contact']}</p>
        )}
        <div className="flex flex-col gap-3">
          <Field id="name" label={t('contactName')} error={fieldErrors['contact.name']}>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
          </Field>
          <Field id="phone" label={t('phone')} error={fieldErrors['contact.phone']}>
            <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} />
          </Field>
          <Field id="email" label={t('email')} error={fieldErrors['contact.email']}>
            <Input id="email" value={email} onChange={(e) => setEmail(e.target.value)} type="email" maxLength={200} />
          </Field>
          <Field id="url" label={t('url')} error={fieldErrors['contact.url']}>
            <Input id="url" value={url} onChange={(e) => setUrl(e.target.value)} type="url" maxLength={500} />
          </Field>
        </div>
      </section>

      <Field id="photos" label={t('photos')} error={fieldErrors['images']}>
        <PhotoUploader photos={images} maxImages={MAX_IMAGES.service} onChange={setImages} />
      </Field>

      <div className="flex justify-between gap-3">
        <Button variant="ghost" onClick={() => router.push('/admin/external-services')}>
          {t('cancel')}
        </Button>
        <div className="flex gap-2">
          {mode === 'edit' && initial.id && (
            <Button
              variant="danger"
              type="button"
              onClick={() => {
                if (!initial.id) return;
                if (!window.confirm(t('confirmDelete'))) return;
                deleteExternalServiceAction(initial.id).catch((err: { digest?: string }) => {
                  // Server actions signal redirects by throwing a digest marker;
                  // re-throw so Next can perform the navigation.
                  if (typeof err?.digest === 'string' && err.digest.startsWith('NEXT_REDIRECT')) throw err;
                  setBanner(t('errors.error'));
                });
              }}
            >
              {t('delete')}
            </Button>
          )}
          <Button onClick={submit} disabled={saving}>
            {mode === 'create' ? t('submit') : t('save')}
          </Button>
        </div>
      </div>
    </div>
  );
}
