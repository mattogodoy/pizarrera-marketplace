import { z } from 'zod';

const emailField = z
  .string()
  .trim()
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Correo inválido')
  .toLowerCase();

export const requestResetSchema = z.object({
  email: emailField,
});
export type RequestResetInput = z.infer<typeof requestResetSchema>;

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16).max(500),
  password: z.string().min(8, 'Mínimo 8 caracteres').max(200),
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
