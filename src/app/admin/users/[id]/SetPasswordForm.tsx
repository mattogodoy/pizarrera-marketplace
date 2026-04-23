'use client';

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { Field } from '@/components/ui/Field';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Button } from '@/components/ui/Button';
import { setUserPasswordAction } from '@/features/admin/users/actions';

export function SetPasswordForm({ userId }: { userId: string }) {
  const t = useTranslations('admin.users.setPassword');
  const [password, setPassword] = useState('');
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setBanner(null);
        startTransition(async () => {
          const r = await setUserPasswordAction(userId, password);
          if (r.ok) {
            setBanner({ kind: 'ok', text: t('saved') });
            setPassword('');
            return;
          }
          const map: Record<string, string> = {
            invalid: t('errors.invalid'),
            forbidden: t('errors.forbidden'),
            admin_target: t('errors.adminTarget'),
            error: t('errors.error'),
          };
          setBanner({ kind: 'err', text: map[r.code] ?? t('errors.error') });
        });
      }}
    >
      <h2 className="text-lg font-semibold">{t('title')}</h2>
      <p className="text-sm text-text-muted">{t('hint')}</p>
      {banner && (
        <p
          className={`rounded-lg p-2 text-sm ${
            banner.kind === 'ok' ? 'bg-mint-soft text-primary' : 'bg-red-50 text-red-800'
          }`}
        >
          {banner.text}
        </p>
      )}
      <Field id="new-password" label={t('newPassword')} hint={t('newPasswordHint')}>
        <PasswordInput
          id="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          minLength={8}
          required
        />
      </Field>
      <Button type="submit" className="self-start" disabled={password.length < 8}>
        {t('submit')}
      </Button>
    </form>
  );
}
