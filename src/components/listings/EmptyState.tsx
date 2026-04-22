export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-text-muted/30 bg-surface p-10 text-center">
      <p className="text-text font-medium">{title}</p>
      {hint && <p className="mt-2 text-sm text-text-muted">{hint}</p>}
    </div>
  );
}
