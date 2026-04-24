import Image from 'next/image';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { auth, signOut } from '@/lib/auth';
import { Button } from '@/components/ui/Button';
import { ChipLink } from '@/components/ui/Chip';

export async function Header() {
  const t = await getTranslations('nav');
  const session = await auth().catch(() => null);
  // Revoked sessions come back with user.id = '' (see lib/auth.ts session callback).
  const user = session?.user?.id ? session.user : null;

  return (
    <header className="border-b border-text-muted/10 bg-surface">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2">
        <Link href="/" className="inline-flex items-center gap-2 text-lg font-bold text-primary">
          <Image src="/logo.png" alt="" width={28} height={28} priority />
          La Pizarrera
        </Link>
        <nav className="flex flex-wrap items-center gap-1">
          {user ? (
            <>
              <Link href="/new-listing" className="inline-flex">
                <Button className="px-4 py-2 text-sm">{t('publish')}</Button>
              </Link>
              <ChipLink href="/account" variant="nav">{t('account')}</ChipLink>
              {user.isAdmin && <ChipLink href="/admin" variant="nav">{t('admin')}</ChipLink>}
              <form
                action={async () => {
                  'use server';
                  await signOut({ redirectTo: '/' });
                }}
              >
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center justify-center px-3 text-sm text-text-muted hover:text-primary focus-visible:outline-primary"
                >
                  {t('logout')}
                </button>
              </form>
            </>
          ) : (
            <>
              <ChipLink href="/login" variant="nav">{t('login')}</ChipLink>
              <Link href="/signup" className="inline-flex">
                <Button className="px-4 py-2 text-sm">{t('signup')}</Button>
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
