import { ListingsGrid } from '@/components/listings/ListingsGrid';

// See comment on src/app/page.tsx: only the filterless render is cached;
// per-filter requests are dynamic because `searchParams` is read.
export const revalidate = 60;

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  return <ListingsGrid rawSearchParams={raw} kind="product" />;
}
