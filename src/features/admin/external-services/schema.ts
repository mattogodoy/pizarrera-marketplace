import { z } from 'zod';
import { SERVICE_CATEGORIES } from '@/features/listings/categories';
import { MAX_IMAGES } from '@/features/listings/constants';

const imageSchema = z.object({
  path: z.string().trim().min(1).max(500),
  sortOrder: z.number().int().min(0),
});

const contactSchema = z.object({
  name: z.string().trim().min(1, 'Requerido').max(120),
  phone: z.string().trim().max(40).optional().default(''),
  email: z.string().trim().max(200).optional().default(''),
  url: z.string().trim().max(500).optional().default(''),
}).superRefine((v, ctx) => {
  if (!v.phone && !v.email && !v.url) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Se necesita al menos teléfono, correo o web',
    });
  }
});

export const externalServiceSchema = z.object({
  title: z.string().trim().min(3, 'Mínimo 3 caracteres').max(120),
  description: z.string().trim().min(10, 'Mínimo 10 caracteres').max(4000),
  category: z.string().trim().min(1),
  images: z.array(imageSchema).min(1, 'Al menos una foto').max(MAX_IMAGES.service, `Máximo ${MAX_IMAGES.service} fotos`),
  contact: contactSchema,
}).superRefine((v, ctx) => {
  if (!(SERVICE_CATEGORIES as readonly string[]).includes(v.category)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['category'],
      message: 'Categoría inválida para un servicio',
    });
  }
});

export type ExternalServiceInput = z.infer<typeof externalServiceSchema>;
