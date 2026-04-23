import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';
import { Button } from '@/components/ui/Button';
import { ConfirmButton } from '@/components/ui/ConfirmButton';
import { getListingById } from '@/features/listings/queries';
import { hasUnresolvedReport } from '@/features/reports/queries';
import {
  adminHideListingAction,
  adminUnhideListingAction,
  adminDeleteListingAction,
} from '@/features/admin/listings/actions';
import { PhotoCarousel } from '@/components/listings/PhotoCarousel';

export const dynamic = 'force-dynamic';

export default async function ListingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listing = await getListingById(id);
  if (!listing) notFound();

  const session = await auth().catch(() => null);
  const isLoggedIn = !!session?.user?.id;
  const isAdmin = Boolean(session?.user?.isAdmin);
  // Anonymous users never see hidden listings. Admins can, so they can
  // unhide or moderate further from the detail page.
  if (listing.state === 'hidden' && !isAdmin) notFound();

  const alreadyReported = isLoggedIn
    ? await hasUnresolvedReport({ reporterId: session!.user!.id, listingId: listing.id })
    : false;
  const t = await getTranslations('listings.detail');
  const tCard = await getTranslations('listings.card');
  const tAdmin = await getTranslations('listings.detail.admin');
  const tCat = await getTranslations(`categories.${listing.kind}`);
  const tReports = await getTranslations('reports');

  const price =
    listing.kind === 'service'
      ? t('consult')
      : listing.isFree
        ? t('free')
        : new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(
            (listing.priceCents ?? 0) / 100,
          );

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 grid gap-6 md:grid-cols-[2fr_1fr]">
      <div className="md:col-span-2">
        <PhotoCarousel images={listing.images} title={listing.title} />
      </div>
      <div>
        <h1 className="text-2xl font-bold">{listing.title}</h1>
        <div className="mt-2 flex items-center gap-3">
          <span className="text-primary font-bold text-2xl">{price}</span>
          {listing.state === 'sold' && (
            <span className="rounded-full bg-text text-surface text-xs font-semibold px-2 py-1">{tCard('sold')}</span>
          )}
        </div>
        <p className="mt-4 whitespace-pre-wrap text-text">{listing.description}</p>
        {isLoggedIn && !alreadyReported && (
          <p className="mt-4">
            <Link href={`/listing/${listing.id}/report`} className="text-sm text-text-muted hover:text-primary">
              {tReports('linkLabel')}
            </Link>
          </p>
        )}
        <p className="mt-4 text-sm text-text-muted">
          {t('categoryLabel')}: {tCat(listing.category)}
        </p>
        {isAdmin && (
          <section className="mt-6 rounded-2xl border border-text-muted/20 bg-surface p-4">
            <h2 className="mb-1 text-sm font-semibold uppercase tracking-wider text-text-muted">
              {tAdmin('title')}
            </h2>
            {listing.state === 'hidden' && (
              <p className="mb-3 rounded-lg bg-yellow-50 p-2 text-xs text-yellow-900">
                {tAdmin('hiddenNotice')}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Link
                href={
                  listing.source === 'external'
                    ? `/admin/external-services/${listing.id}/edit`
                    : `/admin/listings/${listing.id}/edit`
                }
              >
                <Button variant="secondary">{tAdmin('edit')}</Button>
              </Link>
              {listing.state !== 'hidden' ? (
                <form action={async () => { 'use server'; await adminHideListingAction(listing.id); }}>
                  <Button variant="secondary" type="submit">{tAdmin('hide')}</Button>
                </form>
              ) : (
                <form action={async () => { 'use server'; await adminUnhideListingAction(listing.id); }}>
                  <Button variant="secondary" type="submit">{tAdmin('unhide')}</Button>
                </form>
              )}
              <ConfirmButton
                action={async () => { 'use server'; await adminDeleteListingAction(listing.id); }}
                confirmMessage={tAdmin('confirmDelete')}
              >
                {tAdmin('delete')}
              </ConfirmButton>
            </div>
          </section>
        )}
      </div>
      <aside className="rounded-2xl bg-surface p-4 shadow-sm">
        <h2 className="text-sm uppercase tracking-wider text-text-muted mb-3">{t('contact')}</h2>
        {!isLoggedIn ? (
          <p className="text-sm text-text-muted">
            <Link href="/login" className="text-primary underline">
              {t('loginToSeeContact')}
            </Link>
          </p>
        ) : listing.source === 'external' ? (
          (() => {
            const c = (listing.externalContactJson ?? {}) as Record<string, string | null | undefined>;
            return (
              <>
                <p className="font-semibold">{c.name}</p>
                {c.phone && (
                  <p className="mt-1 text-sm">
                    <span className="text-text-muted">{t('phone')}: </span>
                    <a href={`tel:${c.phone}`} className="text-primary">{c.phone}</a>
                  </p>
                )}
                {c.email && (
                  <p className="mt-1 text-sm">
                    <span className="text-text-muted">{t('email')}: </span>
                    <a href={`mailto:${c.email}`} className="text-primary">{c.email}</a>
                  </p>
                )}
                {c.url && (
                  <p className="mt-1 text-sm">
                    <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                      {c.url}
                    </a>
                  </p>
                )}
                <p className="mt-3 text-xs text-text-muted">{t('contactHint')}</p>
              </>
            );
          })()
        ) : listing.owner ? (
          <>
            <p className="font-semibold">{listing.owner.name}</p>
            {listing.owner.phone && (
              <p className="mt-1 text-sm">
                <span className="text-text-muted">{t('phone')}: </span>
                <a href={`tel:${listing.owner.phone}`} className="text-primary">{listing.owner.phone}</a>
              </p>
            )}
            {listing.owner.email && (
              <p className="mt-1 text-sm">
                <span className="text-text-muted">{t('email')}: </span>
                <a href={`mailto:${listing.owner.email}`} className="text-primary">{listing.owner.email}</a>
              </p>
            )}
            {listing.owner.address && (
              <p className="mt-1 text-sm">
                <span className="text-text-muted">{t('address')}: </span>
                {listing.owner.address}
              </p>
            )}
            <p className="mt-3 text-xs text-text-muted">{t('contactHint')}</p>
          </>
        ) : null}
      </aside>
    </main>
  );
}
