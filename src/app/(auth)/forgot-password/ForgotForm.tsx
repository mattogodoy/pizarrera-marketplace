'use client';

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { Banner } from '@/components/ui/Banner';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { requestResetAction } from '@/features/auth/actions';

export function ForgotForm() {
  const t = useTranslations('auth.forgot');
  const [sent, setSent] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  return sent ? (
    <Banner tone="success">{t('success')}</Banner>
  ) : (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(async () => {
          const r = await requestResetAction({ email: String(fd.get('email') ?? '') });
          if (!r.ok && r.code === 'rate_limited') {
            setBanner(t('rateLimited'));
            return;
          }
          setSent(true);
        });
      }}
    >
      {banner && <Banner>{banner}</Banner>}
      <p className="text-sm text-text-muted">{t('hint')}</p>
      <Field id="email" label={t('email')}>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Button type="submit" className="w-full">{t('submit')}</Button>
    </form>
  );
}
