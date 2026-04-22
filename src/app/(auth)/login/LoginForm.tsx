'use client';

import { useState, useTransition } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Button } from '@/components/ui/Button';

export function LoginForm() {
  const t = useTranslations('auth.login');
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(async () => {
          const res = await signIn('credentials', {
            email: String(fd.get('email') ?? ''),
            password: String(fd.get('password') ?? ''),
            redirect: false,
          });
          if (res?.error) {
            const marker = res.error.match(/STATUS:(\w+)/)?.[1] ?? 'invalid';
            const map: Record<string, string> = {
              invalid: t('errors.invalid'),
              pending: t('errors.pending'),
              rejected: t('errors.rejected'),
              deleted: t('errors.deleted'),
              rate_limited: t('errors.rateLimited'),
            };
            setError(map[marker] ?? t('errors.invalid'));
            return;
          }
          router.push('/');
          router.refresh();
        });
      }}
    >
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <Field id="email" label={t('email')}>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field id="password" label={t('password')}>
        <PasswordInput id="password" name="password" autoComplete="current-password" required />
      </Field>
      <Button type="submit" className="w-full">{t('submit')}</Button>
      <a href="/forgot-password" className="text-center text-sm text-text-muted hover:text-primary">
        {t('forgot')}
      </a>
    </form>
  );
}
