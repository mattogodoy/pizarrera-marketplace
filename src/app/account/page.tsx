import { redirect } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';
import { formatPriceEur } from '@/lib/format';
import { listOwnListings } from '@/features/listings/queries';
import { Button } from '@/components/ui/Button';
import { ChipLink } from '@/components/ui/Chip';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { EmptyState } from '@/components/listings/EmptyState';
import {
  setListingStateAction,
  deleteListingAction,
} from '@/features/listings/actions';

export const dynamic = 'force-dynamic';

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) redirect('/login?next=/account');
  const { tab } = await searchParams;
  const tabFilter = tab === 'sold' || tab === 'hidden' ? tab : 'active';
  const listings = await listOwnListings(session.user.id);
  const shown = listings.filter((l) => l.state === tabFilter);
  const t = await getTranslations('listings.account');
  const tCard = await getTranslations('listings.card');

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold">{t('title')}</h1>
          <p className="text-sm text-text-muted">{t('subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/account/profile" className="inline-flex">
            <Button variant="secondary">{t('profileCta')}</Button>
          </Link>
          <Link href="/new-listing" className="inline-flex">
            <Button>{t('newCta')}</Button>
          </Link>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {(['active', 'sold', 'hidden'] as const).map((s) => (
          <ChipLink key={s} href={`/account?tab=${s}`} active={tabFilter === s}>
            {t(`tabs.${s}`)}
          </ChipLink>
        ))}
      </div>

      {shown.length === 0 ? (
        <EmptyState
          title={t(`noListings.${tabFilter}`)}
          action={
            tabFilter === 'active' ? (
              <Link href="/new-listing" className="inline-flex">
                <Button>{t('newCta')}</Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((l) => {
            const cover = l.images[0];
            return (
              <li key={l.id} className="rounded-2xl bg-surface p-3 shadow-sm flex gap-3 items-center">
                <div className="relative w-20 h-20 rounded-lg overflow-hidden bg-mint-soft flex-shrink-0">
                  {cover && <Image src={`/${cover.path}`} alt={l.title} fill sizes="80px" className="object-cover" />}
                </div>
                <div className="flex-1 min-w-0">
                  <Link href={`/listing/${l.id}`} className="font-semibold hover:text-primary block truncate">
                    {l.title}
                  </Link>
                  <p className="text-xs text-text-muted">
                    {l.kind === 'product'
                      ? l.isFree
                        ? tCard('free')
                        : l.priceCents != null
                          ? formatPriceEur(l.priceCents)
                          : '—'
                      : '—'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <Link href={`/account/${l.id}/edit`}>
                    <Button variant="secondary">{t('actions.edit')}</Button>
                  </Link>
                  {l.state === 'active' && l.kind === 'product' && (
                    <form action={async () => { 'use server'; await setListingStateAction(l.id, 'sold'); redirect('/account?tab=sold'); }}>
                      <Button variant="secondary" type="submit">{t('actions.markSold')}</Button>
                    </form>
                  )}
                  {l.state === 'active' && (
                    <form action={async () => { 'use server'; await setListingStateAction(l.id, 'hidden'); redirect('/account?tab=hidden'); }}>
                      <Button variant="secondary" type="submit">{t('actions.hide')}</Button>
                    </form>
                  )}
                  {/* A sold listing is already off the board, so "Hide" here
                      wouldn't change anything visible: we offer the one-click
                      way back instead. */}
                  {l.state === 'sold' && (
                    <form action={async () => { 'use server'; await setListingStateAction(l.id, 'active'); redirect('/account?tab=active'); }}>
                      <Button variant="secondary" type="submit">{t('actions.republish')}</Button>
                    </form>
                  )}
                  {l.state === 'hidden' && (
                    <form action={async () => { 'use server'; await setListingStateAction(l.id, 'active'); redirect('/account?tab=active'); }}>
                      <Button variant="secondary" type="submit">{t('actions.unhide')}</Button>
                    </form>
                  )}
                  <ConfirmButton
                    action={async () => { 'use server'; await deleteListingAction(l.id); }}
                    confirmMessage={t('actions.confirmDelete')}
                  >
                    {t('actions.delete')}
                  </ConfirmButton>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
