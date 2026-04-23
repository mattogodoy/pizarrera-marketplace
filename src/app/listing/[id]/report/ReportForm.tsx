'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Banner } from '@/components/ui/Banner';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { createReportAction } from '@/features/reports/actions';

export function ReportForm({ listingId }: { listingId: string }) {
  const t = useTranslations('reports');
  const router = useRouter();
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [done, setDone] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  if (done) {
    return (
      <div className="flex flex-col gap-4">
        <Banner tone="success">{t('success')}</Banner>
        <Button onClick={() => router.push(`/listing/${listingId}`)}>Volver</Button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setBanner(null);
        startTransition(async () => {
          const r = await createReportAction({ listingId, reason, notes });
          if (r.ok) {
            setDone(true);
            return;
          }
          const map: Record<string, string> = {
            invalid: t('errors.invalid'),
            forbidden: t('errors.forbidden'),
            rate_limited: t('errors.rateLimited'),
            already_reported: t('errors.alreadyReported'),
            error: t('errors.error'),
          };
          setBanner(map[r.code] ?? t('errors.error'));
        });
      }}
    >
      {banner && <Banner>{banner}</Banner>}
      <p className="text-sm text-text-muted">{t('intro')}</p>
      <Field id="reason" label={t('reason')} hint={t('reasonHint')}>
        <Input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={80} required />
      </Field>
      <Field id="notes" label={t('notes')}>
        <textarea
          id="notes"
          value={notes}
          maxLength={2000}
          rows={4}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full rounded-lg border border-text-muted/30 bg-surface px-4 py-3 text-base"
        />
      </Field>
      <Button type="submit" className="self-start">{t('submit')}</Button>
    </form>
  );
}
