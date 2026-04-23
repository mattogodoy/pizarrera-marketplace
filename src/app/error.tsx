'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations('errors');
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="mx-auto max-w-md px-4 py-10 text-center">
      <h1 className="mb-2 text-2xl font-bold">{t('oops')}</h1>
      <p className="text-text-muted">{t('generic')}</p>
      <button onClick={reset} className="mt-6 rounded-lg bg-primary px-4 py-2 text-primary-fg font-semibold">
        {t('retry')}
      </button>
    </main>
  );
}
