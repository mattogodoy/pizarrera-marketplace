'use client';

import { useFormStatus } from 'react-dom';
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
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
  const [errors, setErrors] = useState<Record<string, string[]>>({});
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
            if (r.code === 'duplicate') setBanner('Ya existe una cuenta con ese correo.');
            if (r.code === 'error') setBanner('Algo falló. Inténtalo de nuevo.');
          }
        });
      }}
    >
      {banner && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{banner}</p>
      )}

      <Field id="name" label={t('name')} error={errors.name?.[0]}>
        <Input id="name" name="name" required autoComplete="name" />
      </Field>
      <Field id="email" label={t('email')} error={errors.email?.[0]}>
        <Input id="email" name="email" type="email" required autoComplete="email" />
      </Field>
      <Field id="phone" label={t('phone')} error={errors.phone?.[0]}>
        <Input id="phone" name="phone" required autoComplete="tel" inputMode="tel" />
      </Field>
      <Field id="address" label={t('address')} hint={t('addressHint')} error={errors.address?.[0]}>
        <Input id="address" name="address" autoComplete="street-address" />
      </Field>
      <Field id="password" label={t('password')} hint={t('passwordHint')} error={errors.password?.[0]}>
        <PasswordInput id="password" name="password" required minLength={8} autoComplete="new-password" />
      </Field>

      <Submit />
    </form>
  );
}
