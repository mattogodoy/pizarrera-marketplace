import { z } from 'zod';

export const reportSchema = z.object({
  listingId: z.string().trim().min(1),
  reason: z.string().trim().min(1, 'Requerido').max(80),
  notes: z.string().trim().max(2000).optional().default(''),
});

export type ReportInput = z.infer<typeof reportSchema>;
