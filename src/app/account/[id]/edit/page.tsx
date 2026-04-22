import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';
import { getListingById } from '@/features/listings/queries';
import { EditListingForm } from '../../EditListingForm';

export const dynamic = 'force-dynamic';

export default async function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) redirect('/login?next=/account');
  const { id } = await params;
  const listing = await getListingById(id);
  if (!listing || listing.source !== 'member' || listing.ownerId !== session.user.id) notFound();
  const t = await getTranslations('listings.account.edit');
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-bold mb-6">{t('title')}</h1>
      <EditListingForm listing={{
        id: listing.id,
        kind: listing.kind,
        title: listing.title,
        description: listing.description,
        priceCents: listing.priceCents,
        isFree: listing.isFree,
        category: listing.category,
        images: listing.images.map((i) => ({ path: i.path, sortOrder: i.sortOrder })),
      }} />
    </main>
  );
}
