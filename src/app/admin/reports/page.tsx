import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { listReports } from '@/features/admin/reports/queries';
import { EmptyState } from '@/components/listings/EmptyState';

export const dynamic = 'force-dynamic';

export default async function AdminReportsPage() {
  const rows = await listReports();
  const t = await getTranslations('admin.reports');

  return (
    <main>
      <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>
      {rows.length === 0 ? (
        <EmptyState title={t('empty')} />
      ) : (
        <table className="w-full border-collapse text-sm">
          <thead className="text-left text-text-muted">
            <tr>
              <th className="py-2">{t('columns.listing')}</th>
              <th>{t('columns.reason')}</th>
              <th>{t('columns.reporter')}</th>
              <th>{t('columns.status')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-text-muted/10">
                <td className="py-2">
                  <Link href={`/admin/reports/${r.id}`} className="font-medium hover:text-primary">
                    {r.listing.title}
                  </Link>
                </td>
                <td>{r.reason}</td>
                <td className="text-text-muted">{r.reporter?.name ?? '—'}</td>
                <td>
                  <span className={`rounded-full px-2 py-0.5 text-xs ${r.resolvedAt ? 'bg-mint-soft text-primary' : 'bg-yellow-100 text-yellow-900'}`}>
                    {t(`status.${r.resolvedAt ? 'resolved' : 'open'}`)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
