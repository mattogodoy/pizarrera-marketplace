'use server';

import { headers } from 'next/headers';
import { auth } from '@/lib/auth';
import { limiters } from '@/lib/rate-limit';
import { reportSchema, type ReportInput } from './schema';
import { createReport } from './service';

export async function createReportAction(
  input: ReportInput,
): Promise<{ ok: true } | { ok: false; code: 'invalid' | 'forbidden' | 'rate_limited' | 'error' }> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false, code: 'forbidden' };

  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
  const gate = limiters.suggestion.check(`report:${session.user.id}:${ip}`);
  if (!gate.allowed) return { ok: false, code: 'rate_limited' };

  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: 'invalid' };
  try {
    await createReport({ reporterId: session.user.id, input: parsed.data });
    return { ok: true };
  } catch {
    return { ok: false, code: 'error' };
  }
}
