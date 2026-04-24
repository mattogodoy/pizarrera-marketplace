import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { auth } from '@/lib/auth';
import { ListingCard } from '@/components/listings/ListingCard';
import { FilterBar } from '@/components/listings/FilterBar';
import { EmptyState } from '@/components/listings/EmptyState';
import { searchListings } from '@/features/listings/queries';
import { listingSearchSchema, type ListingSearch } from '@/features/listings/schema';

type Props = {
  rawSearchParams: Record<string, string | string[] | undefined>;
  // When set, pins the listings kind + the FilterBar's active tab. Home page
  // omits this to show everything.
  kind?: 'product' | 'service';
  // Home page renders its own H1; /products and /services don't.
  heading?: string;
  // Services page shows a "suggest a provider" invite for logged-in users.
  showSuggestInvite?: boolean;
};

export async function ListingsGrid({ rawSearchParams, kind, heading, showSuggestInvite }: Props) {
  const t = await getTranslations('listings');
  const parsed = listingSearchSchema.safeParse(kind ? { ...rawSearchParams, kind } : rawSearchParams);
  const filters: Partial<ListingSearch> = parsed.success
    ? parsed.data
    : kind
      ? { sort: 'newest', kind }
      : { sort: 'newest' };
  const rows = await searchListings(filters);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      {heading && <h1 className="mb-6 text-2xl font-bold sm:text-3xl">{heading}</h1>}
      <FilterBar activeKind={kind} />
      {showSuggestInvite && <InviteLink />}
      <div className="mt-6">
        {rows.length === 0 ? (
          <EmptyState title={filters.q ? t('emptySearch') : t('emptyHome')} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {rows.map((l, i) => (
              // First three cards are likely above-fold on most viewports;
              // prefetch their cover image for LCP.
              <ListingCard key={l.id} listing={l} priority={i < 3} />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

async function InviteLink() {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) return null;
  const tSuggest = await getTranslations('suggestions');
  return (
    <p className="mt-3 text-sm text-text-muted">
      {tSuggest('inviteBefore')}{' '}
      <Link href="/suggest-provider" className="text-primary underline">
        {tSuggest('inviteLink')}
      </Link>.
    </p>
  );
}
