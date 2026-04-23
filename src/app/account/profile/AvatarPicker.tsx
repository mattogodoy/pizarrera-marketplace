'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Avatar } from '@/components/ui/Avatar';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { IMAGE_MAX_UPLOAD_BYTES } from '@/features/listings/constants';
import { mapUploadError, type UploadErrorCode } from '@/lib/upload-errors';

export function AvatarPicker({
  value,
  name,
  onChange,
}: {
  value: string | null;
  name: string;
  onChange: (path: string | null) => void;
}) {
  const t = useTranslations('account.profile.avatar');
  const tUpload = useTranslations('listings.new.photos');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function uploadFile(file: File) {
    if (!file.type.startsWith('image/')) {
      setError(mapUploadError('bad_mime', tUpload));
      return;
    }
    if (file.size > IMAGE_MAX_UPLOAD_BYTES) {
      setError(mapUploadError('file_too_large', tUpload));
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const r = await fetch('/api/uploads', { method: 'POST', body: form });
      if (!r.ok) {
        let code: UploadErrorCode = 'unknown';
        try {
          const body = (await r.json()) as { error?: UploadErrorCode };
          if (body.error) code = body.error;
        } catch {
          // non-JSON body — keep 'unknown'
        }
        setError(mapUploadError(code, tUpload));
        return;
      }
      const json = (await r.json()) as { path: string };
      onChange(json.path);
    } finally {
      setUploading(false);
    }
  }

  function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) uploadFile(file);
  }

  function openPicker() {
    inputRef.current?.click();
  }

  const ctaLabel = uploading ? tUpload('uploading') : value ? t('replace') : t('upload');

  return (
    <div className="flex items-center gap-4">
      {/* The 72px avatar itself is the primary tap target — button wrapper
          brings it well over the 44×44 minimum and gives keyboard access via
          Enter/Space. The text button below is secondary for people who don't
          realise the circle is clickable. */}
      <button
        type="button"
        onClick={openPicker}
        disabled={uploading}
        className="rounded-full focus-visible:outline-primary focus-visible:outline-offset-2"
        aria-label={ctaLabel}
      >
        <Avatar path={value} name={name} size="lg" />
      </button>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileInput}
        disabled={uploading}
      />

      <div className="flex flex-col gap-2">
        {error && <Banner className="p-2">{error}</Banner>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={openPicker} disabled={uploading}>
            {ctaLabel}
          </Button>
          {value && (
            <Button type="button" variant="ghost" onClick={() => onChange(null)}>
              {t('remove')}
            </Button>
          )}
        </div>
        <p className="text-xs text-text-muted">{t('hint')}</p>
      </div>
    </div>
  );
}
