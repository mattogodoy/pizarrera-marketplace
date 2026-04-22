import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';
import { SuggestProviderForm } from './SuggestProviderForm';

export const dynamic = 'force-dynamic';

export default async function SuggestProviderPage() {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) redirect('/login?next=/suggest-provider');
  const t = await getTranslations('suggestions');
  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <h1 className="text-2xl font-bold">{t('title')}</h1>
      <p className="mt-1 mb-6 text-sm text-text-muted">{t('subtitle')}</p>
      <SuggestProviderForm />
    </main>
  );
}
