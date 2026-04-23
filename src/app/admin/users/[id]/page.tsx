import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/Button';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { auth } from '@/lib/auth';
import { getUserDetail } from '@/features/admin/users/queries';
import {
  approveUserAction, rejectUserAction, promoteAction, demoteAction, deleteUserAction,
} from '@/features/admin/users/actions';
import { SetPasswordForm } from './SetPasswordForm';

export const dynamic = 'force-dynamic';

export default async function AdminUserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getUserDetail(id);
  if (!user) notFound();
  const session = await auth().catch(() => null);
  const viewerIsMainAdmin = Boolean(session?.user?.isMainAdmin);
  const t = await getTranslations('admin.users');

  return (
    <main>
      <h1 className="mb-2 text-2xl font-bold">{user.name}</h1>
      <p className="text-text-muted">{user.email} · {user.phone}</p>
      {user.address && <p className="text-text-muted">{user.address}</p>}
      <p className="mt-2 text-sm">
        Estado: <span className="font-medium">{t(`status.${user.status}`)}</span>
        {user.isMainAdmin ? (
          <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-fg">
            {t('mainBadge')}
          </span>
        ) : user.isAdmin ? (
          <span className="ml-2 rounded-full bg-mint-soft px-2 py-0.5 text-xs text-primary">admin</span>
        ) : null}
      </p>

      <div className="mt-6 flex flex-wrap gap-3">
        {user.status === 'pending' && (
          <>
            <form action={async () => { 'use server'; await approveUserAction(user.id); }}>
              <Button>{t('actions.approve')}</Button>
            </form>
            <form action={async () => { 'use server'; await rejectUserAction(user.id); }}>
              <Button variant="secondary">{t('actions.reject')}</Button>
            </form>
          </>
        )}
        {viewerIsMainAdmin && user.status === 'approved' && !user.isAdmin && (
          <form action={async () => { 'use server'; await promoteAction(user.id); }}>
            <Button variant="secondary">{t('actions.promote')}</Button>
          </form>
        )}
        {viewerIsMainAdmin && user.isAdmin && !user.isMainAdmin && (
          <form action={async () => { 'use server'; await demoteAction(user.id); }}>
            <Button variant="secondary">{t('actions.demote')}</Button>
          </form>
        )}
        {user.status !== 'deleted' && !user.isMainAdmin && (
          <ConfirmButton
            action={async () => { 'use server'; await deleteUserAction(user.id); }}
            confirmMessage={t('actions.confirmDelete')}
          >
            {t('actions.delete')}
          </ConfirmButton>
        )}
      </div>

      {user.status !== 'deleted' && !user.isAdmin && (
        <section className="mt-8 rounded-2xl bg-surface p-6 shadow-sm">
          <SetPasswordForm userId={user.id} />
        </section>
      )}
    </main>
  );
}
