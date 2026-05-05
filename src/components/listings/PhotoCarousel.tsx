'use client';

import Image from 'next/image';
import { useState } from 'react';
import { useTranslations } from 'next-intl';

export function PhotoCarousel({ images, title }: { images: { path: string }[]; title: string }) {
  const [idx, setIdx] = useState(0);
  const t = useTranslations('listings.nav');
  if (images.length === 0) return null;
  const current = images[idx]!;
  return (
    <div>
      <div className="relative aspect-[16/10] bg-mint-soft rounded-2xl overflow-hidden">
        <Image
          src={`/${current.path}`}
          alt={title}
          fill
          sizes="(min-width: 768px) 66vw, 100vw"
          className="object-contain"
          // First carousel image is the LCP element on /listing/[id].
          priority={idx === 0}
        />
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => setIdx((i) => (i - 1 + images.length) % images.length)}
              className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-surface/90 flex items-center justify-center text-xl"
              aria-label={t('back')}
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => setIdx((i) => (i + 1) % images.length)}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-surface/90 flex items-center justify-center text-xl"
              aria-label={t('next')}
            >
              ›
            </button>
          </>
        )}
      </div>
      {images.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto">
          {images.map((img, i) => (
            <button
              key={img.path}
              type="button"
              onClick={() => setIdx(i)}
              aria-label={t('goToPhoto', { n: i + 1 })}
              aria-current={i === idx ? 'true' : undefined}
              className={`relative w-16 h-16 flex-shrink-0 rounded-lg overflow-hidden border-2 ${i === idx ? 'border-primary' : 'border-transparent'}`}
            >
              <Image src={`/${img.path}`} alt="" fill sizes="64px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
