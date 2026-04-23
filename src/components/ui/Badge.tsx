import { cn } from '@/lib/cn';
import type { ReactNode } from 'react';

// Compact tag used inline for state labels (pending / approved / sold / etc.)
// and the "admin" decorator on user names. Not interactive — if you need a
// tap target, use Chip instead.

type Tone = 'neutral' | 'ok' | 'pending' | 'danger' | 'sold' | 'admin';

const styles: Record<Tone, string> = {
  neutral: 'bg-mint-soft text-primary',
  ok: 'bg-mint-soft text-primary',
  pending: 'bg-warn-soft text-warn-ink',
  danger: 'bg-danger-soft text-danger-ink',
  sold: 'bg-text text-surface',
  admin: 'bg-mint-soft text-primary',
};

export function Badge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
        styles[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
