'use client';

import { useCallback, useState, useTransition } from 'react';

export type ActionResult<Codes extends string = string> =
  | { ok: true }
  | { ok: false; code: Codes; fieldErrors?: Record<string, string> };

export type Banner = { kind: 'ok' | 'err'; text: string };

// Minimal hook that captures the banner + transition + code→message pattern
// used by most <form onSubmit> flows. It intentionally doesn't try to be
// clever: callers pass a function that runs the action, and get back a
// `submit` helper plus the banner / pending / fieldErrors state.
export function useActionForm<Codes extends string = string>() {
  const [banner, setBanner] = useState<Banner | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  const submit = useCallback(
    <T extends ActionResult<Codes>>(
      run: () => Promise<T>,
      opts: {
        onSuccess?: (r: Extract<T, { ok: true }>) => void;
        successMessage?: string;
        errorMessage: (code: Codes) => string;
      },
    ) => {
      setBanner(null);
      setFieldErrors({});
      startTransition(async () => {
        const r = await run();
        if (r.ok) {
          if (opts.successMessage) setBanner({ kind: 'ok', text: opts.successMessage });
          opts.onSuccess?.(r as Extract<T, { ok: true }>);
          return;
        }
        setFieldErrors(r.fieldErrors ?? {});
        setBanner({ kind: 'err', text: opts.errorMessage(r.code) });
      });
    },
    [],
  );

  const clearBanner = useCallback(() => setBanner(null), []);

  return { submit, banner, setBanner, fieldErrors, setFieldErrors, pending, clearBanner };
}
