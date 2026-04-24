import { ListingsGrid } from '@/components/listings/ListingsGrid';

// Reading `searchParams` forces each request with a non-empty query string
// to render dynamically in Next 16, so this `revalidate` only benefits the
// filterless render (i.e. the top-level /, /products visit without any
// `?q=` or `?kind=` etc.). That's still a real win for the common first
// visit. Mutating actions call `revalidateListingPages()` to invalidate the
// cached shell explicitly.
export const revalidate = 60;

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  return <ListingsGrid rawSearchParams={raw} heading="El mercadillo de La Pizarrera" />;
}
