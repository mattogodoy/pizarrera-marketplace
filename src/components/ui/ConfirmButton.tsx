'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Button } from './Button';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

type Props = {
  // Server action (or any promise-returning function) invoked on confirm.
  action: () => Promise<void> | void;
  // Prompt shown in the native browser dialog. Keep it short and specific
  // — the user sees it in OS-locale framing, so the sentence itself is
  // what communicates context.
  confirmMessage: string;
  children: ReactNode;
  variant?: Variant;
  disabled?: boolean;
} & Pick<ButtonHTMLAttributes<HTMLButtonElement>, 'className'>;

/**
 * Wraps a destructive server-action form with a native-confirm gate. Drop-in
 * replacement for a `<form action={...}><Button variant="danger">…</Button></form>`
 * pair. The browser's built-in dialog is deliberately synchronous and modal:
 * ideal for senior users who won't miss a small inline "¿Seguro?" button.
 */
export function ConfirmButton({
  action,
  confirmMessage,
  children,
  variant = 'danger',
  disabled,
  className,
}: Props) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(confirmMessage)) e.preventDefault();
      }}
    >
      <Button type="submit" variant={variant} disabled={disabled} className={className}>
        {children}
      </Button>
    </form>
  );
}
