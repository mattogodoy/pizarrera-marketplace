import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';
import { Button } from '@/components/ui/Button';
import { selfDeleteAction } from '@/features/account/actions';

export const dynamic = 'force-dynamic';

export default async function DeleteAccountPage() {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) redirect('/login?next=/account/delete');
  const t = await getTranslations('account.delete');

  return (
    <main className="mx-auto max-w-lg px-4 py-10 text-center">
      <h1 className="mb-4 text-2xl font-bold">{t('title')}</h1>
      <p className="mb-6 text-text-muted">{t('body')}</p>
      <div className="flex justify-center gap-3">
        <Link href="/account/profile">
          <Button variant="ghost">{t('cancel')}</Button>
        </Link>
        <form action={async () => { 'use server'; await selfDeleteAction(); }}>
          <Button variant="danger" type="submit">{t('confirm')}</Button>
        </form>
      </div>
    </main>
  );
}
