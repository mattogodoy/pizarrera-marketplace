import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';
import Link from 'next/link';
import { ListingCard } from '@/components/listings/ListingCard';
import { FilterBar } from '@/components/listings/FilterBar';
import { EmptyState } from '@/components/listings/EmptyState';
import { searchListings } from '@/features/listings/queries';
import { listingSearchSchema } from '@/features/listings/schema';

export const dynamic = 'force-dynamic';

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const parsed = listingSearchSchema.safeParse({ ...raw, kind: 'service' });
  const filters = parsed.success ? parsed.data : { sort: 'newest' as const, kind: 'service' as const };
  const t = await getTranslations('listings');
  const rows = await searchListings(filters);
  const session = await auth().catch(() => null);
  const isLoggedIn = !!session?.user?.id;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <FilterBar activeKind="service" />
      {isLoggedIn && (
        <p className="mt-3 text-sm text-text-muted">
          ¿Conoces un buen profesional?{' '}
          <Link href="/suggest-provider" className="text-primary underline">
            Sugiérelo
          </Link>.
        </p>
      )}
      <div className="mt-6">
        {rows.length === 0 ? (
          <EmptyState title={t('emptySearch')} />
        ) : (
          <Suspense>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {rows.map((l) => (
                <ListingCard key={l.id} listing={l} />
              ))}
            </div>
          </Suspense>
        )}
      </div>
    </main>
  );
}
