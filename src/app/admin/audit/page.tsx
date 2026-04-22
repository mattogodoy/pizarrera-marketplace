import { getTranslations } from 'next-intl/server';
import { listAuditActions } from '@/features/admin/audit/queries';
import { EmptyState } from '@/components/listings/EmptyState';

export const dynamic = 'force-dynamic';

export default async function AdminAuditPage() {
  const rows = await listAuditActions({});
  const t = await getTranslations('admin.audit');

  return (
    <main>
      <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>
      {rows.length === 0 ? (
        <EmptyState title={t('empty')} />
      ) : (
        <table className="w-full border-collapse text-sm">
          <thead className="text-left text-text-muted">
            <tr>
              <th className="py-2">{t('columns.when')}</th>
              <th>{t('columns.who')}</th>
              <th>{t('columns.what')}</th>
              <th>{t('columns.target')}</th>
              <th>{t('columns.notes')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id} className="border-t border-text-muted/10">
                <td className="py-2 text-text-muted">{a.createdAt.toLocaleString('es-ES')}</td>
                <td>{a.admin.name}</td>
                <td>{t(`actions.${a.action}`)}</td>
                <td className="text-text-muted">{a.targetType}{a.targetId ? `:${a.targetId.slice(0, 6)}…` : ''}</td>
                <td className="text-text-muted">{a.notes ?? ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
