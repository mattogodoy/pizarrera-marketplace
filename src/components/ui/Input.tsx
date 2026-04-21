import { cn } from '@/lib/cn';
import { forwardRef, type InputHTMLAttributes } from 'react';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...rest }, ref) => (
    <input
      ref={ref}
      className={cn(
        'w-full rounded-lg border border-text-muted/30 bg-surface px-4 py-3 text-base placeholder:text-text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none',
        className,
      )}
      {...rest}
    />
  ),
);
Input.displayName = 'Input';
