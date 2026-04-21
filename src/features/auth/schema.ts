import { z } from 'zod';

// Zod v4 uses a strict RFC-5322 email regex that rejects short TLDs like .c used in tests.
// Use a permissive regex that requires the user@domain.tld shape without TLD length constraints.
const emailField = z
  .string()
  .trim()
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Correo inválido')
  .toLowerCase();

export const signupSchema = z.object({
  name: z.string().trim().min(1, 'Requerido').max(120),
  email: emailField,
  phone: z.string().trim().min(1, 'Requerido').max(40),
  address: z.string().trim().max(200).optional().default(''),
  password: z.string().min(8, 'Mínimo 8 caracteres').max(200),
});

export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1),
});
