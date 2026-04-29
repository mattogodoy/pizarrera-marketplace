import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { Button } from '@/components/ui/Button';
import { ProfileForm } from './ProfileForm';
import { ChangePasswordForm } from './ChangePasswordForm';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) redirect('/login?next=/account/profile');
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      name: true,
      phone: true,
      address: true,
      email: true,
      avatarPath: true,
      notifyOnNewListing: true,
    },
  });
  if (!user) notFound();

  const t = await getTranslations('account.profile');

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <div className="mb-10">
        <Link href="/account" className="text-sm text-text-muted hover:text-primary">
          ← {t('back')}
        </Link>
        <h1 className="mt-2 text-2xl font-bold">{t('title')}</h1>
        <p className="text-sm text-text-muted">{user.email}</p>
      </div>

      {/* Profile data renders flat, no card — this is the page's primary
          content, not a secondary section. */}
      <ProfileForm
        initial={{
          name: user.name,
          phone: user.phone,
          address: user.address ?? '',
          avatarPath: user.avatarPath,
          notifyOnNewListing: user.notifyOnNewListing,
        }}
      />

      {/* Divider rather than nested card: change-password is a distinct
          action block but belongs on the same surface. */}
      <div className="my-10 border-t border-text-muted/15" />
      <ChangePasswordForm />

      {/* Danger zone gets a visual warning hint (soft red tint), not another
          identical white card — so it clearly reads as different in kind. */}
      <section className="mt-10 rounded-2xl border border-danger/20 bg-danger-soft/50 p-6">
        <h2 className="text-lg font-semibold text-danger-ink">{t('danger.title')}</h2>
        <p className="mt-2 text-sm text-danger-ink/80">{t('danger.deleteHint')}</p>
        <Link href="/account/delete" className="mt-3 inline-flex">
          <Button variant="danger">{t('danger.deleteCta')}</Button>
        </Link>
      </section>
    </main>
  );
}
