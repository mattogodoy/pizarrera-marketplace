import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { listUsers } from '@/features/admin/users/queries';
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
      <div className="mb-4 flex gap-2 text-sm">
        <FilterLink href="/admin/users" active={!statusFilter}>
          Todos
        </FilterLink>
        <FilterLink href="/admin/users?status=pending" active={statusFilter === 'pending'}>
          {t('status.pending')}
        </FilterLink>
        <FilterLink href="/admin/users?status=approved" active={statusFilter === 'approved'}>
          {t('status.approved')}
        </FilterLink>
        <FilterLink href="/admin/users?status=rejected" active={statusFilter === 'rejected'}>
          {t('status.rejected')}
        </FilterLink>
      </div>
      <table className="w-full border-collapse text-sm">
        <thead className="text-left text-text-muted">
          <tr>
            <th className="py-2">Nombre</th>
            <th>Email</th>
            <th>Estado</th>
            <th>Creado</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id} className="border-t border-text-muted/10">
              <td className="py-2">
                <Link href={`/admin/users/${u.id}`} className="font-medium hover:text-primary">
                  {u.name}
                </Link>
                {u.isAdmin && (
                  <span className="ml-2 rounded-full bg-mint-soft px-2 py-0.5 text-xs text-primary">
                    admin
                  </span>
                )}
              </td>
              <td>{u.email}</td>
              <td>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${
                    u.status === 'pending'
                      ? 'bg-yellow-100 text-yellow-900'
                      : 'bg-mint-soft text-primary'
                  }`}
                >
                  {t(`status.${u.status}`)}
                </span>
              </td>
              <td className="text-text-muted">{u.createdAt.toLocaleDateString('es-ES')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}

function FilterLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={`rounded-full px-3 py-1 ${
        active
          ? 'bg-primary text-primary-fg'
          : 'bg-surface text-text hover:bg-mint-soft'
      }`}
    >
      {children}
    </Link>
  );
}

function isStatus(v: string | undefined): v is UserStatus {
  return v === 'pending' || v === 'approved' || v === 'rejected' || v === 'deleted';
}
