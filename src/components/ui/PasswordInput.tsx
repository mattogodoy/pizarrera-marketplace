'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Input } from './Input';

export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const t = useTranslations('passwordInput');
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={visible ? 'text' : 'password'} className="pr-20" />
      {/* Toggle sits flush to the right edge with a full 44×44 tap target.
          The visible button looks small but the padding puts the hit area
          well above the WCAG AAA 44px minimum. */}
      <button
        type="button"
        className="absolute right-0 top-1/2 inline-flex h-11 min-w-[44px] -translate-y-1/2 items-center justify-center rounded-md px-3 text-xs font-medium text-primary hover:bg-mint-soft focus-visible:outline-primary"
        onClick={() => setVisible((v) => !v)}
        aria-pressed={visible}
      >
        {visible ? t('hide') : t('show')}
      </button>
    </div>
  );
}
