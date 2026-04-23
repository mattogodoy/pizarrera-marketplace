import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { getReportById } from '@/features/admin/reports/queries';
import { Button } from '@/components/ui/Button';
import {
  hideListingByReportAction,
  banOwnerByReportAction,
  dismissReportAction,
} from '@/features/admin/reports/actions';

export const dynamic = 'force-dynamic';

export default async function AdminReportDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await getReportById(id);
  if (!r) notFound();
  const t = await getTranslations('admin.reports');

  return (
    <main>
      <h1 className="mb-2 text-2xl font-bold">{r.listing.title}</h1>
      <p className="text-sm">
        <Link href={`/listing/${r.listing.id}`} className="text-primary underline">
          {t('viewListing')}
        </Link>
      </p>
      <dl className="mt-4 text-sm space-y-1">
        <div><dt className="inline text-text-muted">{t('detail.reason')}: </dt><dd className="inline font-medium">{r.reason}</dd></div>
        {r.notes && <div><dt className="inline text-text-muted">{t('detail.notes')}: </dt><dd className="inline">{r.notes}</dd></div>}
        <div><dt className="inline text-text-muted">{t('detail.reporter')}: </dt><dd className="inline">{r.reporter?.name ?? '—'}</dd></div>
      </dl>
      {!r.resolvedAt && (
        <div className="mt-6 flex flex-wrap gap-3">
          <form action={async () => { 'use server'; await hideListingByReportAction(r.id); }}>
            <Button variant="secondary" type="submit">{t('actions.hide')}</Button>
          </form>
          {r.listing.ownerId && (
            <form action={async () => { 'use server'; await banOwnerByReportAction(r.id); }}>
              <Button variant="danger" type="submit">{t('actions.ban')}</Button>
            </form>
          )}
          <form action={async () => { 'use server'; await dismissReportAction(r.id); }}>
            <Button variant="ghost" type="submit">{t('actions.dismiss')}</Button>
          </form>
        </div>
      )}
    </main>
  );
}
