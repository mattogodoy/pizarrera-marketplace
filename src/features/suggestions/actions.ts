'use server';

import { headers } from 'next/headers';
import { auth } from '@/lib/auth';
import { limiters } from '@/lib/rate-limit';
import { createSuggestion } from './service';
import { suggestionSchema, type SuggestionInput } from './schema';

export async function createSuggestionAction(
  input: SuggestionInput,
): Promise<{ ok: true } | { ok: false; code: 'invalid' | 'rate_limited' | 'forbidden' | 'error' }> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false, code: 'forbidden' };

  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
  const gate = limiters.suggestion.check(`suggestion:${session.user.id}:${ip}`);
  if (!gate.allowed) return { ok: false, code: 'rate_limited' };

  const parsed = suggestionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };

  try {
    await createSuggestion({ suggestedById: session.user.id, input: parsed.data });
    return { ok: true };
  } catch {
    return { ok: false, code: 'error' };
  }
}
