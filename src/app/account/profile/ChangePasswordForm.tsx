'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Field } from '@/components/ui/Field';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Button } from '@/components/ui/Button';
import { Banner } from '@/components/ui/Banner';
import { changePasswordAction, type ChangePasswordActionResult } from '@/features/account/actions';
import { useActionForm } from '@/lib/use-action-form';

type Code = Exclude<ChangePasswordActionResult, { ok: true }>['code'];

export function ChangePasswordForm() {
  const t = useTranslations('account.profile.password');
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const { submit, banner, pending } = useActionForm<Code>();

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit(
          () => changePasswordAction({ currentPassword, newPassword }),
          {
            successMessage: t('saved'),
            onSuccess: () => { setCurrent(''); setNew(''); },
            errorMessage: (code) =>
              code === 'wrong_password'
                ? t('errors.wrong')
                : code === 'invalid'
                  ? t('errors.invalid')
                  : t('errors.error'),
          },
        );
      }}
    >
      <h2 className="text-lg font-semibold">{t('title')}</h2>
      {banner && <Banner tone={banner.kind === 'ok' ? 'success' : 'error'}>{banner.text}</Banner>}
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
      <Button type="submit" className="self-start" disabled={pending}>{t('save')}</Button>
    </form>
  );
}
