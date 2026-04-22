'use client';

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { requestResetAction } from '@/features/auth/actions';

export function ForgotForm() {
  const t = useTranslations('auth.forgot');
  const tLogin = useTranslations('auth.login.errors');
  const [sent, setSent] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  return sent ? (
    <p className="rounded-lg bg-mint-soft p-4 text-primary">{t('success')}</p>
  ) : (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(async () => {
          const r = await requestResetAction({ email: String(fd.get('email') ?? '') });
          if (!r.ok && r.code === 'rate_limited') {
            setBanner(tLogin('rateLimited'));
            return;
          }
          setSent(true);
        });
      }}
    >
      {banner && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{banner}</p>}
      <p className="text-sm text-text-muted">{t('hint')}</p>
      <Field id="email" label={t('email')}>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Button type="submit" className="w-full">{t('submit')}</Button>
    </form>
  );
}
