'use client';

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { Field } from '@/components/ui/Field';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Button } from '@/components/ui/Button';
import { changePasswordAction } from '@/features/account/actions';

export function ChangePasswordForm() {
  const t = useTranslations('account.profile.password');
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setBanner(null);
        startTransition(async () => {
          const r = await changePasswordAction({ currentPassword, newPassword });
          if (r.ok) {
            setBanner({ kind: 'ok', text: t('saved') });
            setCurrent('');
            setNew('');
          } else {
            const text =
              r.code === 'wrong_password'
                ? t('errors.wrong')
                : r.code === 'invalid'
                  ? t('errors.invalid')
                  : t('errors.error');
            setBanner({ kind: 'err', text });
          }
        });
      }}
    >
      <h2 className="text-lg font-semibold">{t('title')}</h2>
      {banner && (
        <p
          className={`rounded-lg p-2 text-sm ${
            banner.kind === 'ok' ? 'bg-mint-soft text-primary' : 'bg-red-50 text-red-800'
          }`}
        >
          {banner.text}
        </p>
      )}
      <Field id="currentPassword" label={t('current')}>
        <PasswordInput
          id="currentPassword"
          value={currentPassword}
          onChange={(e) => setCurrent(e.target.value)}
          autoComplete="current-password"
          required
        />
      </Field>
      <Field id="newPassword" label={t('new')} hint={t('newHint')}>
        <PasswordInput
          id="newPassword"
          value={newPassword}
          onChange={(e) => setNew(e.target.value)}
          autoComplete="new-password"
          minLength={8}
          required
        />
      </Field>
      <Button type="submit" className="self-start">{t('save')}</Button>
    </form>
  );
}
