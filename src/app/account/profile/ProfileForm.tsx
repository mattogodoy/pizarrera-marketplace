'use client';

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { Banner } from '@/components/ui/Banner';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { updateProfileAction } from '@/features/account/actions';
import { AvatarPicker } from './AvatarPicker';

type Props = {
  initial: { name: string; phone: string; address: string; avatarPath: string | null };
};

export function ProfileForm({ initial }: Props) {
  const t = useTranslations('account.profile.info');
  const [name, setName] = useState(initial.name);
  const [phone, setPhone] = useState(initial.phone);
  const [address, setAddress] = useState(initial.address);
  const [avatarPath, setAvatarPath] = useState<string | null>(initial.avatarPath);
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [, startTransition] = useTransition();

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setStatus('idle');
        startTransition(async () => {
          const r = await updateProfileAction({ name, phone, address, avatarPath });
          setStatus(r.ok ? 'saved' : 'error');
        });
      }}
    >
      <h2 className="text-lg font-semibold">{t('title')}</h2>
      {status === 'saved' && <Banner tone="success">{t('saved')}</Banner>}
      {status === 'error' && <Banner>{t('error')}</Banner>}
      <AvatarPicker value={avatarPath} name={name} onChange={setAvatarPath} />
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
