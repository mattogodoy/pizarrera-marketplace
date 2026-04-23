import { ListingsGrid } from '@/components/listings/ListingsGrid';

export const dynamic = 'force-dynamic';

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  return <ListingsGrid rawSearchParams={raw} kind="service" showSuggestInvite />;
}
