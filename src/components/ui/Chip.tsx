import Link from 'next/link';
import { cn } from '@/lib/cn';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';

// A tappable pill for filter tabs and nav segments. Enforces 44×44 targets
// so senior users can hit them reliably on phones (design principle #1).
// Active state: mint primary + white text; inactive: surface with text.

type Variant = 'filter' | 'nav';
type Tone = 'primary' | 'neutral';

type CommonProps = {
  active?: boolean;
  variant?: Variant;
  tone?: Tone;
  children: ReactNode;
  className?: string;
};

const base =
  'inline-flex min-h-[44px] items-center justify-center px-4 text-sm font-medium focus-visible:outline-primary';

const shape: Record<Variant, string> = {
  filter: 'rounded-full',
  nav: 'rounded-lg',
};

function styleFor(active: boolean, tone: Tone): string {
  if (active) {
    return tone === 'primary'
      ? 'bg-primary text-primary-fg'
      : 'bg-mint-soft text-primary';
  }
  return 'bg-surface text-text hover:bg-mint-soft';
}

export function ChipLink({
  href,
  active = false,
  variant = 'filter',
  tone = 'primary',
  children,
  className,
  ...rest
}: CommonProps & { href: string } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'className' | 'children'>) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(base, shape[variant], styleFor(active, tone), className)}
      {...rest}
    >
      {children}
    </Link>
  );
}

export function ChipButton({
  active = false,
  variant = 'filter',
  tone = 'primary',
  children,
  className,
  type = 'button',
  ...rest
}: CommonProps & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={cn(base, shape[variant], styleFor(active, tone), className)}
      {...rest}
    >
      {children}
    </button>
  );
}
