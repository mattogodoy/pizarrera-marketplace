import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getSuggestionById } from '@/features/admin/suggestions/queries';
import { Button } from '@/components/ui/Button';
import {
  acceptSuggestionAction,
  rejectSuggestionAction,
} from '@/features/admin/suggestions/actions';

export const dynamic = 'force-dynamic';

export default async function AdminSuggestionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSuggestionById(id);
  if (!s) notFound();
  const t = await getTranslations('admin.suggestions');
  const tCat = await getTranslations('categories.service');

  return (
    <main>
      <h1 className="mb-4 text-2xl font-bold">{s.name}</h1>
      <dl className="text-sm space-y-1">
        <div><dt className="inline text-text-muted">{t('detail.category')}: </dt><dd className="inline font-medium">{tCat(s.category)}</dd></div>
        <div><dt className="inline text-text-muted">{t('detail.contact')}: </dt><dd className="inline font-medium">{s.contact}</dd></div>
        <div><dt className="inline text-text-muted">{t('detail.suggestedBy')}: </dt><dd className="inline font-medium">{s.suggestedBy.name}</dd></div>
        <div><dt className="inline text-text-muted">{t('detail.status')}: </dt><dd className="inline font-medium">{t(`status.${s.status}`)}</dd></div>
      </dl>
      {s.notes && <p className="mt-4 whitespace-pre-wrap text-text">{s.notes}</p>}

      {s.status === 'pending' && (
        <div className="mt-6 flex gap-3">
          <form action={async () => { 'use server'; await acceptSuggestionAction(s.id); }}>
            <Button>{t('actions.accept')}</Button>
          </form>
          <form action={async (fd) => {
            'use server';
            const note = String(fd.get('note') ?? '') || undefined;
            await rejectSuggestionAction(s.id, note);
          }}>
            <input name="note" placeholder={t('actions.rejectNote')} className="rounded-lg border border-text-muted/30 bg-surface px-3 py-2 text-sm" />
            <Button variant="secondary" type="submit">{t('actions.reject')}</Button>
          </form>
        </div>
      )}
    </main>
  );
}
