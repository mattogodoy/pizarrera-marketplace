'use client';

import Image from 'next/image';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Banner } from '@/components/ui/Banner';
import { IMAGE_MAX_UPLOAD_BYTES } from '@/features/listings/constants';
import { mapUploadError, type UploadErrorCode } from '@/lib/upload-errors';

export type Photo = { path: string; sortOrder: number };

type Props = {
  photos: Photo[];
  maxImages: number;
  onChange: (photos: Photo[]) => void;
};

export function PhotoUploader({ photos, maxImages, onChange }: Props) {
  const t = useTranslations('listings.new.photos');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOverOuter, setDragOverOuter] = useState(false);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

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
          setError(mapUploadError('file_too_large', t));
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
          setError(mapUploadError(code, t));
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
      {error && <Banner className="mb-2 p-2">{error}</Banner>}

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

              {/* Bottom action strip — each button is 44px tall so even on
                  narrow phone tiles (~100px wide) they clear the WCAG AAA
                  target. Arrows split 50/50 with the remove button. */}
              <div className="absolute inset-x-0 bottom-0 grid grid-cols-[1fr_1fr_auto] gap-1 bg-gradient-to-t from-black/60 to-transparent p-1">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); moveTo(i, i - 1); }}
                  disabled={i === 0}
                  className="inline-flex h-11 items-center justify-center rounded bg-surface/90 text-base leading-none disabled:opacity-30"
                  aria-label={t('moveLeft')}
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); moveTo(i, i + 1); }}
                  disabled={i === photos.length - 1}
                  className="inline-flex h-11 items-center justify-center rounded bg-surface/90 text-base leading-none disabled:opacity-30"
                  aria-label={t('moveRight')}
                >
                  ›
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); removeAt(i); }}
                  className="inline-flex h-11 items-center justify-center rounded bg-danger px-3 text-xs font-medium text-danger-fg leading-none"
                >
                  {t('remove')}
                </button>
              </div>
            </div>
          );
        })}

        {canAddMore && (
          <label className="group flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg bg-mint-soft px-2 text-center text-sm text-primary transition hover:bg-mint">
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleFileInput}
              disabled={uploading}
            />
            {/* SVG + (not a glyph) so it renders geometrically centred —
                the "+" character's font metrics make it sit above centre. */}
            <span aria-hidden className="grid h-9 w-9 place-items-center rounded-full bg-surface text-primary transition group-hover:scale-105">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M7 1v12M1 7h12" />
              </svg>
            </span>
            <span>{uploading ? t('uploading') : t('dropOrPick')}</span>
          </label>
        )}
      </div>
    </div>
  );
}
