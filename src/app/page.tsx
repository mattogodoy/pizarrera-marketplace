import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { ListingCard } from '@/components/listings/ListingCard';
import { FilterBar } from '@/components/listings/FilterBar';
import { EmptyState } from '@/components/listings/EmptyState';
import { searchListings } from '@/features/listings/queries';
import { listingSearchSchema } from '@/features/listings/schema';

export const dynamic = 'force-dynamic';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const parsed = listingSearchSchema.safeParse(raw);
  const t = await getTranslations('listings');
  const filters = parsed.success ? parsed.data : { sort: 'newest' as const };
  const rows = await searchListings(filters);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="mb-6 text-3xl font-bold">La Pizarrera</h1>
      <FilterBar />
      <div className="mt-6">
        {rows.length === 0 ? (
          <EmptyState
            title={filters.q ? t('emptySearch') : t('emptyHome')}
          />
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
