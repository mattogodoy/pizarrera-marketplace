import { z } from 'zod';

const emailField = z.string().trim().email('Correo inválido').toLowerCase();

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
