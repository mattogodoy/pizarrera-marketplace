import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { listSuggestions } from '@/features/admin/suggestions/queries';
import { EmptyState } from '@/components/listings/EmptyState';

export const dynamic = 'force-dynamic';

export default async function AdminSuggestionsPage() {
  const rows = await listSuggestions();
  const t = await getTranslations('admin.suggestions');
  const tCat = await getTranslations('categories.service');

  return (
    <main>
      <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>
      {rows.length === 0 ? (
        <EmptyState title={t('empty')} />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((s) => (
            <li key={s.id} className="rounded-2xl bg-surface p-3 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/admin/suggestions/${s.id}`} className="font-semibold hover:text-primary block truncate">
                    {s.name}
                  </Link>
                  <p className="text-xs text-text-muted">
                    {tCat(s.category)} · {s.suggestedBy.name}
                  </p>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-xs ${s.status === 'pending' ? 'bg-yellow-100 text-yellow-900' : 'bg-mint-soft text-primary'}`}>
                  {t(`status.${s.status}`)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
