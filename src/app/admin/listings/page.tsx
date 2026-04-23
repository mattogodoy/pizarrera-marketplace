import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import type { ListingState } from '@prisma/client';
import { listAllListings, type AdminListingState } from '@/features/admin/listings/queries';
import { ChipLink } from '@/components/ui/Chip';
import { Badge } from '@/components/ui/Badge';

export const dynamic = 'force-dynamic';

const STATES: AdminListingState[] = ['all', 'active', 'sold', 'hidden'];

export default async function AdminListingsPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>;
}) {
  const { state } = await searchParams;
  const stateFilter: AdminListingState = isAdminListingState(state) ? state : 'all';
  const listings = await listAllListings({ state: stateFilter });
  const t = await getTranslations('admin.listings');

  return (
    <main>
      <h1 className="mb-4 text-2xl font-bold">{t('title')}</h1>
      <div className="mb-4 flex flex-wrap gap-2">
        {STATES.map((s) => (
          <ChipLink
            key={s}
            href={s === 'all' ? '/admin/listings' : `/admin/listings?state=${s}`}
            active={stateFilter === s}
          >
            {t(`stateFilters.${s}`)}
          </ChipLink>
        ))}
      </div>

      {listings.length === 0 ? (
        <p className="text-text-muted">{t('empty')}</p>
      ) : (
        <table className="w-full border-collapse text-sm">
          <thead className="text-left text-text-muted">
            <tr>
              <th className="py-2">{t('columns.title')}</th>
              <th>{t('columns.owner')}</th>
              <th>{t('columns.state')}</th>
              <th>{t('columns.created')}</th>
            </tr>
          </thead>
          <tbody>
            {listings.map((l) => (
              <tr key={l.id} className="border-t border-text-muted/10">
                <td className="py-2">
                  <Link href={`/listing/${l.id}`} className="font-medium hover:text-primary">
                    {l.title}
                  </Link>
                </td>
                <td className="text-text-muted">
                  {l.owner ? l.owner.name : t('ownerExternal')}
                </td>
                <td>
                  <StateBadge state={l.state} label={t(`state.${l.state}`)} />
                </td>
                <td className="text-text-muted">{l.createdAt.toLocaleDateString('es-ES')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}

function StateBadge({ state, label }: { state: ListingState; label: string }) {
  const tone = state === 'hidden' ? 'pending' : state === 'sold' ? 'sold' : 'ok';
  return <Badge tone={tone}>{label}</Badge>;
}

function isAdminListingState(v: string | undefined): v is AdminListingState {
  return v === 'all' || v === 'active' || v === 'sold' || v === 'hidden';
}
