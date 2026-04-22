import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { auth, signOut } from '@/lib/auth';

export async function Header() {
  const t = await getTranslations('nav');
  const session = await auth().catch(() => null);
  // Revoked sessions come back with user.id = '' (see lib/auth.ts session callback).
  const user = session?.user?.id ? session.user : null;

  return (
    <header className="border-b border-text-muted/10 bg-surface">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link href="/" className="text-lg font-bold text-primary">
          La Pizarrera
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          {user ? (
            <>
              <Link
                href="/new-listing"
                className="rounded-lg bg-primary px-3 py-1.5 text-primary-fg font-semibold"
              >
                {t('publish')}
              </Link>
              <Link href="/account">{t('account')}</Link>
              {user.isAdmin && <Link href="/admin">{t('admin')}</Link>}
              <form
                action={async () => {
                  'use server';
                  await signOut({ redirectTo: '/' });
                }}
              >
                <button type="submit" className="text-text-muted hover:text-primary">
                  {t('logout')}
                </button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login">{t('login')}</Link>
              <Link
                href="/signup"
                className="rounded-lg bg-primary px-3 py-1.5 text-primary-fg font-semibold"
              >
                {t('signup')}
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
