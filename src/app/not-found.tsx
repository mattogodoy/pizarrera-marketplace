import { getTranslations } from 'next-intl/server';

export default async function NotFoundPage() {
  const t = await getTranslations('errors');
  return (
    <main className="mx-auto max-w-md px-4 py-10 text-center">
      <h1 className="mb-2 text-2xl font-bold">404</h1>
      <p className="text-text-muted">{t('notFound')}</p>
    </main>
  );
}
