'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Field } from '@/components/ui/Field';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Button } from '@/components/ui/Button';
import { resetPasswordAction } from '@/features/auth/actions';

export function ResetForm({ token }: { token: string | null }) {
  const t = useTranslations('auth.reset');
  const router = useRouter();
  const [banner, setBanner] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [, startTransition] = useTransition();

  if (!token) {
    return <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{t('errors.tokenMissing')}</p>;
  }

  if (done) {
    return (
      <div className="flex flex-col gap-4">
        <p className="rounded-lg bg-mint-soft p-4 text-primary">{t('success')}</p>
        <Button onClick={() => router.push('/login')}>{t('goToLogin')}</Button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(async () => {
          const r = await resetPasswordAction({
            token,
            password: String(fd.get('password') ?? ''),
          });
          if (!r.ok) {
            setBanner(r.code === 'invalid_token' ? t('errors.invalid') : 'Revisa los datos.');
            return;
          }
          setDone(true);
        });
      }}
    >
      {banner && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{banner}</p>}
      <Field id="password" label={t('password')} hint={t('passwordHint')}>
        <PasswordInput id="password" name="password" minLength={8} required autoComplete="new-password" />
      </Field>
      <Button type="submit" className="w-full">{t('submit')}</Button>
    </form>
  );
}
