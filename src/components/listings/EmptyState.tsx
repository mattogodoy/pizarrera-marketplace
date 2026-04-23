import type { ReactNode } from 'react';

// Left-aligned, no dashed-border template shape. Soft mint panel only when
// there's a next-step to teach — otherwise just the sentence. Call sites pass
// `action` as a ReactNode (usually a <Link> wrapping a Button).
export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl bg-mint-soft/50 p-6">
      <p className="text-text font-medium">{title}</p>
      {hint && <p className="mt-1 text-sm text-text-muted">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
