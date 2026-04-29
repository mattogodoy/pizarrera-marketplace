import { z } from 'zod';

export const profileSchema = z.object({
  name: z.string().trim().min(1, 'Requerido').max(120),
  phone: z.string().trim().min(1, 'Requerido').max(40),
  address: z.string().trim().max(200).optional().default(''),
  // null means "clear the avatar"; undefined means "leave unchanged".
  avatarPath: z.string().trim().min(1).max(500).nullable().optional(),
  notifyOnNewListing: z.boolean(),
});
export type ProfileInput = z.infer<typeof profileSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Requerido'),
  newPassword: z.string().min(8, 'Mínimo 8 caracteres').max(200),
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
