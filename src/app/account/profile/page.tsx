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
    select: { name: true, phone: true, address: true, email: true },
  });
  if (!user) notFound();

  const t = await getTranslations('account.profile');

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 space-y-8">
      <div>
        <Link href="/account" className="text-sm text-text-muted hover:text-primary">
          ← {t('back')}
        </Link>
        <h1 className="mt-2 text-2xl font-bold">{t('title')}</h1>
        <p className="text-sm text-text-muted">{user.email}</p>
      </div>

      <section className="rounded-2xl bg-surface p-6 shadow-sm">
        <ProfileForm
          initial={{
            name: user.name,
            phone: user.phone,
            address: user.address ?? '',
          }}
        />
      </section>

      <section className="rounded-2xl bg-surface p-6 shadow-sm">
        <ChangePasswordForm />
      </section>

      <section className="rounded-2xl border border-red-200 bg-red-50/40 p-6">
        <h2 className="text-lg font-semibold text-red-900">{t('danger.title')}</h2>
        <p className="mt-2 text-sm text-red-900/80">{t('danger.deleteHint')}</p>
        <Link href="/account/delete" className="inline-flex mt-3">
          <Button variant="danger">{t('danger.deleteCta')}</Button>
        </Link>
      </section>
    </main>
  );
}
