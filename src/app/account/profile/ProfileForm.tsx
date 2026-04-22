'use client';

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { updateProfileAction } from '@/features/account/actions';

type Props = {
  initial: { name: string; phone: string; address: string };
};

export function ProfileForm({ initial }: Props) {
  const t = useTranslations('account.profile.info');
  const [name, setName] = useState(initial.name);
  const [phone, setPhone] = useState(initial.phone);
  const [address, setAddress] = useState(initial.address);
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setStatus('idle');
        startTransition(async () => {
          const r = await updateProfileAction({ name, phone, address });
          setStatus(r.ok ? 'saved' : 'error');
        });
      }}
    >
      <h2 className="text-lg font-semibold">{t('title')}</h2>
      {status === 'saved' && (
        <p className="rounded-lg bg-mint-soft p-2 text-sm text-primary">{t('saved')}</p>
      )}
      {status === 'error' && (
        <p className="rounded-lg bg-red-50 p-2 text-sm text-red-800">{t('error')}</p>
      )}
      <Field id="name" label={t('name')}>
        <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
      </Field>
      <Field id="phone" label={t('phone')}>
        <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={40} required />
      </Field>
      <Field id="address" label={t('address')}>
        <Input id="address" value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} />
      </Field>
      <Button type="submit" className="self-start">{t('save')}</Button>
    </form>
  );
}
