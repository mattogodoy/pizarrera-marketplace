import type { ZodIssue } from 'zod';

// Flattens nested Zod issues to a dotted-path → message map, so consumers
// can render errors next to each input (including deeply nested ones like
// `contact.email`). First error per path wins. An issue at the root of an
// object gets the key `_root`.
//
// House style: every action that returns `fieldErrors` uses this shape.
// Prefer this over Zod's native `flatten()` — that one only handles
// top-level keys and loses nested paths.
export function collectFieldErrors(issues: readonly ZodIssue[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.length === 0 ? '_root' : issue.path.join('.');
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}
