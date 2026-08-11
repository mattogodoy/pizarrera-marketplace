import Image from 'next/image';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { formatPriceEur } from '@/lib/format';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';

type Img = { path: string; sortOrder: number };
type Props = {
  listing: {
    id: string;
    kind: 'product' | 'service';
    title: string;
    priceCents: number | null;
    isFree: boolean;
    state: 'active' | 'sold' | 'hidden';
    category: string;
    createdAt: Date;
    images: Img[];
    owner: { id: string; name: string; avatarPath: string | null } | null;
  };
  // Hint that this card renders above the fold — passes `priority` down to
  // `next/image` so the browser prefetches it as the LCP candidate.
  priority?: boolean;
};

export async function ListingCard({ listing, priority = false }: Props) {
  const t = await getTranslations('listings.card');
  const cat = await getTranslations(`categories.${listing.kind}`);
  const cover = listing.images[0];
  const price =
    listing.kind === 'service'
      ? t('consult')
      : listing.isFree
        ? t('free')
        : formatPriceEur(listing.priceCents ?? 0);

  return (
    <Link
      href={`/listing/${listing.id}`}
      className="block rounded-2xl bg-surface shadow-sm hover:shadow-md transition overflow-hidden"
    >
      <div className="aspect-[16/10] bg-mint-soft relative">
        {cover && (
          <Image
            src={`/${cover.path}`}
            alt={listing.title}
            fill
            sizes="(min-width: 768px) 33vw, 100vw"
            className="object-cover"
            priority={priority}
          />
        )}
        {/* Unreachable today — ListingCard only ever receives active listings
            (via ListingsGrid / searchListings), so this never renders. Kept
            deliberately as insurance in case sold listings are ever listed
            again; see docs/superpowers/specs/2026-08-11-hide-sold-listings-design.md. */}
        {listing.state === 'sold' && (
          <Badge tone="sold" className="absolute top-2 right-2 font-semibold">
            {t('sold')}
          </Badge>
        )}
      </div>
      <div className="p-4">
        <h2 className="font-semibold text-base leading-tight">{listing.title}</h2>
        <div className="mt-2 flex items-center justify-between">
          <span className="text-primary font-bold text-lg">{price}</span>
          <span className="text-xs rounded-full bg-mint-soft text-primary px-2 py-0.5">
            {cat(listing.category)}
          </span>
        </div>
        {listing.owner && (
          <div className="mt-2 flex items-center gap-2 text-xs text-text-muted">
            <Avatar path={listing.owner.avatarPath} name={listing.owner.name} size="sm" />
            <span className="truncate">{listing.owner.name}</span>
          </div>
        )}
      </div>
    </Link>
  );
}
