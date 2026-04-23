import { z } from 'zod';

// Read-side schema for `listing.externalContactJson`. The write side uses a
// stricter schema (contactSchema) with a superRefine requiring at least one
// contact channel — we don't re-enforce that on read: if somebody managed to
// write a half-filled row we'd rather show the partial data than crash.
export const externalContactReadSchema = z.object({
  name: z.string().optional().default(''),
  phone: z.string().optional().default(''),
  email: z.string().optional().default(''),
  url: z.string().optional().default(''),
});

export type ExternalContact = z.infer<typeof externalContactReadSchema>;

export function parseExternalContact(value: unknown): ExternalContact {
  const r = externalContactReadSchema.safeParse(value);
  return r.success ? r.data : { name: '', phone: '', email: '', url: '' };
}
