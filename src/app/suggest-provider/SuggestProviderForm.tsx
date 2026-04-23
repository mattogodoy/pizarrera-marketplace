'use client';

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { Banner } from '@/components/ui/Banner';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { SERVICE_CATEGORIES } from '@/features/listings/categories';
import { createSuggestionAction } from '@/features/suggestions/actions';

export function SuggestProviderForm() {
  const t = useTranslations('suggestions');
  const tForm = useTranslations('suggestions.form');
  const tCat = useTranslations('categories.service');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('OTHER');
  const [contact, setContact] = useState('');
  const [notes, setNotes] = useState('');
  const [done, setDone] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  if (done) {
    return <p className="rounded-lg bg-mint-soft p-4 text-primary">{t('success')}</p>;
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setBanner(null);
        startTransition(async () => {
          const r = await createSuggestionAction({ name, category, contact, notes });
          if (r.ok) setDone(true);
          else setBanner(t(`errors.${r.code}`));
        });
      }}
    >
      {banner && <Banner>{banner}</Banner>}
      <Field id="name" label={tForm('name')}>
        <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
      </Field>
      <Field id="category" label={tForm('category')}>
        <div className="grid grid-cols-2 gap-2">
          {SERVICE_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`rounded-lg border px-4 py-3 text-left ${
                category === c ? 'border-primary bg-mint-soft' : 'border-text-muted/30 bg-surface'
              }`}
            >
              {tCat(c)}
            </button>
          ))}
        </div>
      </Field>
      <Field id="contact" label={tForm('contact')} hint={tForm('contactHint')}>
        <Input id="contact" value={contact} onChange={(e) => setContact(e.target.value)} maxLength={400} required />
      </Field>
      <Field id="notes" label={tForm('notes')} hint={tForm('notesHint')}>
        <textarea
          id="notes"
          value={notes}
          maxLength={2000}
          rows={4}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full rounded-lg border border-text-muted/30 bg-surface px-4 py-3 text-base"
        />
      </Field>
      <Button type="submit" className="self-start">{tForm('submit')}</Button>
    </form>
  );
}
