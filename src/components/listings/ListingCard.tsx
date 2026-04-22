import Image from 'next/image';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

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
    owner: { id: string; name: string } | null;
  };
};

export async function ListingCard({ listing }: Props) {
  const t = await getTranslations('listings.card');
  const cat = await getTranslations(`categories.${listing.kind}`);
  const cover = listing.images[0];
  const price =
    listing.kind === 'service'
      ? t('consult')
      : listing.isFree
        ? t('free')
        : formatPrice(listing.priceCents ?? 0);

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
          />
        )}
        {listing.state === 'sold' && (
          <span className="absolute top-2 right-2 rounded-full bg-text text-surface text-xs font-semibold px-2 py-1">
            {t('sold')}
          </span>
        )}
      </div>
      <div className="p-4">
        <h3 className="font-semibold text-base leading-tight">{listing.title}</h3>
        <div className="mt-2 flex items-center justify-between">
          <span className="text-primary font-bold text-lg">{price}</span>
          <span className="text-xs rounded-full bg-mint-soft text-primary px-2 py-0.5">
            {cat(listing.category)}
          </span>
        </div>
        {listing.owner && (
          <p className="mt-1 text-xs text-text-muted">{listing.owner.name}</p>
        )}
      </div>
    </Link>
  );
}

function formatPrice(cents: number): string {
  const euros = cents / 100;
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(euros);
}
