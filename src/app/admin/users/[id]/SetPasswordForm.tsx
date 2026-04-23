'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Field } from '@/components/ui/Field';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Button } from '@/components/ui/Button';
import { Banner } from '@/components/ui/Banner';
import { setUserPasswordAction } from '@/features/admin/users/actions';
import { useActionForm } from '@/lib/use-action-form';

type Code = 'invalid' | 'forbidden' | 'admin_target' | 'error';

export function SetPasswordForm({ userId }: { userId: string }) {
  const t = useTranslations('admin.users.setPassword');
  const [password, setPassword] = useState('');
  const { submit, banner, pending } = useActionForm<Code>();

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit(
          () => setUserPasswordAction(userId, password),
          {
            successMessage: t('saved'),
            onSuccess: () => setPassword(''),
            errorMessage: (code) => {
              const map: Record<Code, string> = {
                invalid: t('errors.invalid'),
                forbidden: t('errors.forbidden'),
                admin_target: t('errors.adminTarget'),
                error: t('errors.error'),
              };
              return map[code] ?? t('errors.error');
            },
          },
        );
      }}
    >
      <h2 className="text-lg font-semibold">{t('title')}</h2>
      <p className="text-sm text-text-muted">{t('hint')}</p>
      {banner && <Banner tone={banner.kind === 'ok' ? 'success' : 'error'}>{banner.text}</Banner>}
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
      <Button type="submit" className="self-start" disabled={password.length < 8 || pending}>
        {t('submit')}
      </Button>
    </form>
  );
}
