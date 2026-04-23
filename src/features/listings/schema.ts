import { z } from 'zod';
import { isValidCategoryForKind, PRODUCT_CATEGORIES, SERVICE_CATEGORIES } from './categories';
import { MAX_IMAGES } from './constants';

const imageSchema = z.object({
  path: z.string().trim().min(1).max(500),
  sortOrder: z.number().int().min(0),
});

const commonFields = {
  title: z.string().trim().min(3, 'Mínimo 3 caracteres').max(120),
  description: z.string().trim().min(10, 'Mínimo 10 caracteres').max(4000),
  category: z.string().trim().min(1),
  // Min-images check is kind-specific (see superRefine): products need at
  // least 1 photo, services are optional.
  images: z.array(imageSchema),
};

const productShape = z.object({
  ...commonFields,
  kind: z.literal('product'),
  priceCents: z.number().int().nonnegative().nullable(),
  isFree: z.boolean(),
});

const serviceShape = z.object({
  ...commonFields,
  kind: z.literal('service'),
  priceCents: z.null(),
  isFree: z.literal(false),
});

const base = z.discriminatedUnion('kind', [productShape, serviceShape]);

export const createListingSchema = base.superRefine((data, ctx) => {
  if (!isValidCategoryForKind(data.category, data.kind)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['category'],
      message: 'Categoría inválida para este tipo',
    });
  }
  const maxImgs = MAX_IMAGES[data.kind];
  if (data.images.length > maxImgs) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['images'],
      message: `Máximo ${maxImgs} fotos`,
    });
  }
  if (data.kind === 'product' && data.images.length < 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['images'],
      message: 'Al menos una foto',
    });
  }
  if (data.kind === 'product') {
    if (data.isFree && data.priceCents !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['priceCents'],
        message: 'Un artículo gratis no puede tener precio',
      });
    }
    if (!data.isFree && data.priceCents === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['priceCents'],
        message: 'Poné un precio o marcá como gratis',
      });
    }
  }
});

export type CreateListingInput = z.infer<typeof createListingSchema>;

export const updateListingSchema = createListingSchema;
export type UpdateListingInput = CreateListingInput;

export const listingSearchSchema = z.object({
  q: z.string().trim().min(1).max(120).optional(),
  kind: z.enum(['product', 'service']).optional(),
  category: z.string().trim().min(1).optional(),
  minPrice: z.coerce.number().int().nonnegative().optional(),
  maxPrice: z.coerce.number().int().nonnegative().optional(),
  // Explicit truthy-literal match. `z.coerce.boolean()` treats any non-empty
  // string as true, so `?onlyFree=false` would (surprisingly) filter to free.
  onlyFree: z
    .string()
    .transform((v) => v === '1' || v === 'true')
    .optional(),
  sort: z.enum(['newest', 'priceAsc', 'priceDesc']).default('newest'),
});

export type ListingSearch = z.infer<typeof listingSearchSchema>;

export const ALLOWED_PRODUCT_CATEGORIES: readonly string[] = PRODUCT_CATEGORIES;
export const ALLOWED_SERVICE_CATEGORIES: readonly string[] = SERVICE_CATEGORIES;
