import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getListingById } from '@/features/listings/queries';
import { adminUpdateListingAction } from '@/features/admin/listings/actions';
import { EditListingForm } from '@/app/account/EditListingForm';

export const dynamic = 'force-dynamic';

// Admin-scoped edit page for member listings. External services use
// /admin/external-services/[id]/edit instead — they have a different shape
// (no owner, custom contact fields).
export default async function AdminEditListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listing = await getListingById(id);
  if (!listing || listing.source !== 'member') notFound();
  const t = await getTranslations('listings.account.edit');

  return (
    <main>
      <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>
      <EditListingForm
        listing={{
          id: listing.id,
          kind: listing.kind,
          title: listing.title,
          description: listing.description,
          priceCents: listing.priceCents,
          isFree: listing.isFree,
          category: listing.category,
          images: listing.images.map((i) => ({ path: i.path, sortOrder: i.sortOrder })),
        }}
        action={adminUpdateListingAction}
        redirectTo={`/listing/${listing.id}`}
      />
    </main>
  );
}
