import Link from 'next/link';
import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import { listExternalServices } from '@/features/admin/external-services/queries';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/listings/EmptyState';

export const dynamic = 'force-dynamic';

export default async function AdminExternalServicesPage() {
  const rows = await listExternalServices();
  const t = await getTranslations('admin.externalServices');
  const tCat = await getTranslations('categories.service');

  return (
    <main>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <Link href="/admin/external-services/new" className="inline-flex">
          <Button>{t('newCta')}</Button>
        </Link>
      </div>

      {rows.length === 0 ? (
        <EmptyState title={t('empty')} />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((l) => {
            const cover = l.images[0];
            return (
              <li key={l.id} className="rounded-2xl bg-surface p-3 shadow-sm flex gap-3 items-center">
                <div className="relative w-16 h-16 rounded-lg overflow-hidden bg-mint-soft flex-shrink-0">
                  {cover && <Image src={`/${cover.path}`} alt={l.title} fill sizes="64px" className="object-cover" />}
                </div>
                <div className="flex-1 min-w-0">
                  <Link href={`/admin/external-services/${l.id}/edit`} className="font-semibold hover:text-primary block truncate">
                    {l.title}
                  </Link>
                  <p className="text-xs text-text-muted">{tCat(l.category)}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
