'use client';

import { useState, useTransition } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Banner } from '@/components/ui/Banner';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Button } from '@/components/ui/Button';
import { checkLoginStatusAction } from '@/features/auth/actions';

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
        const email = String(fd.get('email') ?? '');
        startTransition(async () => {
          const res = await signIn('credentials', {
            email,
            password: String(fd.get('password') ?? ''),
            redirect: false,
          });
          if (res?.error) {
            // Try the explicit marker first (rate_limited survives the v5
            // error flattening in most builds). Fall back to a status peek
            // on the email so pending/rejected/deleted accounts get the
            // right message even when Auth.js swallows the thrown marker.
            const marker = res.error.match(/STATUS:(\w+)/)?.[1];
            if (marker === 'rate_limited') {
              setError(t('errors.rateLimited'));
              return;
            }
            const status = await checkLoginStatusAction(email);
            const map: Record<string, string> = {
              pending: t('errors.pending'),
              rejected: t('errors.rejected'),
              deleted: t('errors.deleted'),
            };
            setError(map[status] ?? t('errors.invalid'));
            return;
          }
          router.push('/');
          router.refresh();
        });
      }}
    >
      {error && <Banner>{error}</Banner>}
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
