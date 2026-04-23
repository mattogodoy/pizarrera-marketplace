import { cn } from '@/lib/cn';
import type { ReactNode } from 'react';

type Tone = 'error' | 'success' | 'warn';

const styles: Record<Tone, string> = {
  error: 'bg-danger-soft text-danger-ink',
  success: 'bg-mint-soft text-primary',
  warn: 'bg-warn-soft text-warn-ink',
};

// Page-level feedback strip used under form headings. Always a <p> so it
// reads sensibly when there's a single line; block-level spacing at the call
// site. Pass a `role` of 'alert' when surfacing a blocking error so AT
// re-announces it; omit for quiet success confirmations.
export function Banner({
  tone = 'error',
  children,
  className,
  role,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
  role?: 'alert' | 'status';
}) {
  return (
    <p
      role={role ?? (tone === 'error' ? 'alert' : 'status')}
      className={cn('rounded-lg p-3 text-sm', styles[tone], className)}
    >
      {children}
    </p>
  );
}
