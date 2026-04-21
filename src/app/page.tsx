import { useTranslations } from 'next-intl';

export default function HomePage() {
  const t = useTranslations('app');
  return (
    <main className="mx-auto max-w-4xl p-6">
      <h1 className="text-3xl font-bold text-primary">{t('name')}</h1>
      <p className="text-text-muted mt-2">{t('tagline')}</p>
    </main>
  );
}
