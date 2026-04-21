import { getTranslations } from 'next-intl/server';

export default async function HomePage() {
  const t = await getTranslations('app');
  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="text-3xl font-bold">{t('name')}</h1>
      <p className="mt-2 text-text-muted">{t('tagline')}</p>
      <p className="mt-10 rounded-lg bg-mint-soft p-6 text-primary">
        Las publicaciones llegan pronto. Por ahora, podés crear tu cuenta y esperar la aprobación.
      </p>
    </main>
  );
}
