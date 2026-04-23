'use client';

import { useFormStatus } from 'react-dom';
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { Banner } from '@/components/ui/Banner';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Button } from '@/components/ui/Button';
import { signupAction } from '@/features/auth/actions';

function Submit() {
  const { pending } = useFormStatus();
  const t = useTranslations('auth.signup');
  return (
    <Button type="submit" disabled={pending} className="w-full">
      {t('submit')}
    </Button>
  );
}

export function SignupForm() {
  const t = useTranslations('auth.signup');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-4"
      action={(fd) => {
        startTransition(async () => {
          const r = await signupAction(fd);
          if (r.ok === false) {
            if (r.fieldErrors) setErrors(r.fieldErrors);
            if (r.code === 'duplicate') setBanner(t('errors.duplicate'));
            if (r.code === 'error') setBanner(t('errors.error'));
          }
        });
      }}
    >
      {banner && <Banner>{banner}</Banner>}

      <Field id="name" label={t('name')} error={errors.name}>
        <Input id="name" name="name" required autoComplete="name" />
      </Field>
      <Field id="email" label={t('email')} error={errors.email}>
        <Input id="email" name="email" type="email" required autoComplete="email" />
      </Field>
      <Field id="phone" label={t('phone')} error={errors.phone}>
        <Input id="phone" name="phone" required autoComplete="tel" inputMode="tel" />
      </Field>
      <Field id="address" label={t('address')} hint={t('addressHint')} error={errors.address}>
        <Input id="address" name="address" autoComplete="street-address" />
      </Field>
      <Field id="password" label={t('password')} hint={t('passwordHint')} error={errors.password}>
        <PasswordInput id="password" name="password" required minLength={8} autoComplete="new-password" />
      </Field>

      <Submit />
    </form>
  );
}
