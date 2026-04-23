import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';
import { getListingById } from '@/features/listings/queries';
import { hasUnresolvedReport } from '@/features/reports/queries';
import { ReportForm } from './ReportForm';

export const dynamic = 'force-dynamic';

export default async function ReportListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth().catch(() => null);
  if (!session?.user?.id) redirect(`/login?next=/listing/${id}/report`);
  const listing = await getListingById(id);
  if (!listing || listing.state === 'hidden') notFound();
  const alreadyReported = await hasUnresolvedReport({
    reporterId: session.user.id,
    listingId: listing.id,
  });
  const t = await getTranslations('reports');
  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <h1 className="mb-1 text-2xl font-bold">{t('title')}</h1>
      <p className="mb-6 text-sm text-text-muted">{listing.title}</p>
      {alreadyReported ? (
        <p className="rounded-lg bg-mint-soft p-4 text-primary">{t('alreadyReported')}</p>
      ) : (
        <ReportForm listingId={listing.id} />
      )}
    </main>
  );
}
