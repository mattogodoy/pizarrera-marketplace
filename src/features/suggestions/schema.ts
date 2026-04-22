import { z } from 'zod';
import { SERVICE_CATEGORIES } from '@/features/listings/categories';

export const suggestionSchema = z.object({
  name: z.string().trim().min(1, 'Requerido').max(120),
  category: z.string().trim().min(1),
  contact: z.string().trim().min(1, 'Requerido').max(400),
  notes: z.string().trim().max(2000).optional().default(''),
}).superRefine((v, ctx) => {
  if (!(SERVICE_CATEGORIES as readonly string[]).includes(v.category)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['category'],
      message: 'Categoría inválida para un servicio',
    });
  }
});

export type SuggestionInput = z.infer<typeof suggestionSchema>;
