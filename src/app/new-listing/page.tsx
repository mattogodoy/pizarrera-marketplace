import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';
import { NewListingForm } from './NewListingForm';

export const dynamic = 'force-dynamic';

export default async function NewListingPage() {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) redirect('/login?next=/new-listing');
  const t = await getTranslations('listings.new');
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-bold">{t('title')}</h1>
      <p className="mt-2 mb-6 rounded-lg bg-mint-soft p-3 text-sm text-primary">{t('banner')}</p>
      <NewListingForm />
    </main>
  );
}
