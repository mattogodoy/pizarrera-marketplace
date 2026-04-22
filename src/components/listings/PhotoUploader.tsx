'use client';

import Image from 'next/image';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { IMAGE_MAX_UPLOAD_BYTES, IMAGE_MAX_UPLOAD_MB } from '@/features/listings/constants';

export type Photo = { path: string; sortOrder: number };

type Props = {
  photos: Photo[];
  maxImages: number;
  onChange: (photos: Photo[]) => void;
};

type UploadErrorCode =
  | 'file_too_large'
  | 'bad_mime'
  | 'invalid_image'
  | 'rate_limited'
  | 'unauthorized'
  | 'file_missing'
  | 'unknown';

export function PhotoUploader({ photos, maxImages, onChange }: Props) {
  const t = useTranslations('listings.new.photos');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOverOuter, setDragOverOuter] = useState(false);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  function messageFor(code: UploadErrorCode): string {
    switch (code) {
      case 'file_too_large':
        return t('errorTooLarge', { maxMb: IMAGE_MAX_UPLOAD_MB });
      case 'bad_mime':
        return t('errorBadFormat');
      case 'invalid_image':
        return t('errorInvalidImage');
      case 'rate_limited':
        return t('errorRateLimited');
      case 'unauthorized':
        return t('errorUnauthorized');
      case 'file_missing':
      case 'unknown':
      default:
        return t('errorGeneric');
    }
  }

  async function processFiles(files: File[]) {
    if (!files.length) return;
    setUploading(true);
    setError(null);
    try {
      let current = photos;
      for (const f of files) {
        if (current.length >= maxImages) break;
        if (!f.type.startsWith('image/')) continue;
        // Client-side size check: fail fast instead of uploading megabytes
        // just to get a 413 back.
        if (f.size > IMAGE_MAX_UPLOAD_BYTES) {
          setError(messageFor('file_too_large'));
          continue;
        }
        const form = new FormData();
        form.append('file', f);
        const r = await fetch('/api/uploads', { method: 'POST', body: form });
        if (!r.ok) {
          let code: UploadErrorCode = 'unknown';
          try {
            const body = (await r.json()) as { error?: UploadErrorCode };
            if (body.error) code = body.error;
          } catch {
            // non-JSON body — keep 'unknown'
          }
          setError(messageFor(code));
          continue;
        }
        const json = (await r.json()) as { path: string };
        current = [...current, { path: json.path, sortOrder: current.length }];
        onChange(current);
      }
    } finally {
      setUploading(false);
    }
  }

  function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    processFiles(files);
  }

  function outerDragOver(e: React.DragEvent) {
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      setDragOverOuter(true);
    }
  }

  function outerDrop(e: React.DragEvent) {
    if (e.dataTransfer.files.length > 0) {
      e.preventDefault();
      setDragOverOuter(false);
      const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'));
      processFiles(files);
    }
  }

  function removeAt(index: number) {
    const next = photos.filter((_, i) => i !== index).map((p, i) => ({ ...p, sortOrder: i }));
    onChange(next);
  }

  function moveTo(fromIndex: number, toIndex: number) {
    if (fromIndex === toIndex || toIndex < 0 || toIndex >= photos.length) return;
    const next = [...photos];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved!);
    onChange(next.map((p, i) => ({ ...p, sortOrder: i })));
  }

  const canAddMore = photos.length < maxImages;

  return (
    <div>
      {error && <p className="mb-2 rounded-lg bg-red-50 p-2 text-sm text-red-800">{error}</p>}

      {photos.length > 1 && (
        <p className="mb-2 text-xs text-text-muted">{t('reorderHint')}</p>
      )}

      <div
        onDragOver={outerDragOver}
        onDragLeave={() => setDragOverOuter(false)}
        onDrop={outerDrop}
        className={`grid grid-cols-3 gap-3 rounded-lg p-1 transition ${
          dragOverOuter ? 'ring-2 ring-primary bg-mint-soft/40' : ''
        }`}
      >
        {photos.map((img, i) => {
          const isSource = draggingIndex === i;
          const isTarget = hoverIndex === i && draggingIndex !== null && draggingIndex !== i;
          return (
            <div
              key={img.path}
              draggable
              onDragStart={(e) => {
                setDraggingIndex(i);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragEnd={() => {
                setDraggingIndex(null);
                setHoverIndex(null);
              }}
              onDragOver={(e) => {
                if (draggingIndex !== null && draggingIndex !== i) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  setHoverIndex(i);
                }
              }}
              onDragLeave={() => {
                if (hoverIndex === i) setHoverIndex(null);
              }}
              onDrop={(e) => {
                if (draggingIndex !== null) {
                  e.preventDefault();
                  e.stopPropagation();
                  moveTo(draggingIndex, i);
                }
              }}
              className={`relative aspect-square cursor-grab overflow-hidden rounded-lg bg-mint-soft transition ${
                isSource ? 'opacity-40' : ''
              } ${isTarget ? 'ring-2 ring-primary' : ''}`}
            >
              <Image src={`/${img.path}`} alt="" fill sizes="140px" className="object-cover pointer-events-none" />

              {i === 0 && (
                <span className="absolute top-1 left-1 rounded bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-fg">
                  {t('cover')}
                </span>
              )}

              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-black/55 to-transparent p-1">
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); moveTo(i, i - 1); }}
                    disabled={i === 0}
                    className="rounded bg-surface/90 px-1.5 py-0.5 text-sm leading-none disabled:opacity-30"
                    aria-label={t('moveLeft')}
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); moveTo(i, i + 1); }}
                    disabled={i === photos.length - 1}
                    className="rounded bg-surface/90 px-1.5 py-0.5 text-sm leading-none disabled:opacity-30"
                    aria-label={t('moveRight')}
                  >
                    ›
                  </button>
                </div>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); removeAt(i); }}
                  className="rounded bg-surface/90 px-1.5 py-0.5 text-[11px] leading-none"
                >
                  {t('remove')}
                </button>
              </div>
            </div>
          );
        })}

        {canAddMore && (
          <label className="flex aspect-square cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-text-muted/40 px-2 text-center text-sm text-text-muted hover:border-primary hover:text-primary">
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleFileInput}
              disabled={uploading}
            />
            <span>{uploading ? t('uploading') : t('dropOrPick')}</span>
          </label>
        )}
      </div>
    </div>
  );
}
