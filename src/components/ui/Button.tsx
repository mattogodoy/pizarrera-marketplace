import { cn } from '@/lib/cn';
import { forwardRef, type ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

const styles: Record<Variant, string> = {
  primary: 'bg-primary text-primary-fg hover:bg-primary/90 disabled:opacity-50',
  secondary: 'bg-mint-soft text-primary hover:bg-mint-soft/70 disabled:opacity-50',
  danger: 'bg-danger text-danger-fg hover:bg-danger/90 disabled:opacity-50',
  ghost: 'bg-transparent text-text hover:bg-mint-soft',
};

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }>(
  ({ className, variant = 'primary', ...rest }, ref) => (
    <button
      ref={ref}
      className={cn(
        'inline-flex items-center justify-center rounded-lg px-4 py-3 text-base font-semibold min-h-[44px] focus-visible:outline-primary',
        styles[variant],
        className,
      )}
      {...rest}
    />
  ),
);
Button.displayName = 'Button';
