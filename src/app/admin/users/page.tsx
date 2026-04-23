import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { listUsers } from '@/features/admin/users/queries';
import { ChipLink } from '@/components/ui/Chip';
import { Badge } from '@/components/ui/Badge';
import type { UserStatus } from '@prisma/client';

export const dynamic = 'force-dynamic';

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const statusFilter = isStatus(status) ? status : undefined;
  const users = await listUsers({ status: statusFilter });
  const t = await getTranslations('admin.users');

  return (
    <main>
      <h1 className="mb-4 text-2xl font-bold">{t('title')}</h1>
      <div className="mb-4 flex flex-wrap gap-2">
        <ChipLink href="/admin/users" active={!statusFilter}>{t('all')}</ChipLink>
        <ChipLink href="/admin/users?status=pending" active={statusFilter === 'pending'}>{t('status.pending')}</ChipLink>
        <ChipLink href="/admin/users?status=approved" active={statusFilter === 'approved'}>{t('status.approved')}</ChipLink>
        <ChipLink href="/admin/users?status=rejected" active={statusFilter === 'rejected'}>{t('status.rejected')}</ChipLink>
        <ChipLink href="/admin/users?status=deleted" active={statusFilter === 'deleted'}>{t('status.deleted')}</ChipLink>
      </div>
      <table className="w-full border-collapse text-sm">
        <thead className="text-left text-text-muted">
          <tr>
            <th className="py-2">{t('columns.name')}</th>
            <th>{t('columns.email')}</th>
            <th>{t('columns.status')}</th>
            <th>{t('columns.createdAt')}</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id} className="border-t border-text-muted/10">
              <td className="py-2">
                <Link href={`/admin/users/${u.id}`} className="font-medium hover:text-primary">
                  {u.name}
                </Link>
                {u.isAdmin && <Badge tone="admin" className="ml-2">admin</Badge>}
              </td>
              <td>{u.email}</td>
              <td>
                <Badge tone={u.status === 'pending' ? 'pending' : u.status === 'deleted' ? 'danger' : 'ok'}>
                  {t(`status.${u.status}`)}
                </Badge>
              </td>
              <td className="text-text-muted">{u.createdAt.toLocaleDateString('es-ES')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}

function isStatus(v: string | undefined): v is UserStatus {
  return v === 'pending' || v === 'approved' || v === 'rejected' || v === 'deleted';
}
