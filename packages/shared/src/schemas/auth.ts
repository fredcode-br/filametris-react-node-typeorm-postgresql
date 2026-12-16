import { z } from 'zod';
import { requiredText } from '../primitives.js';

export const email = () =>
  z
    .string({ error: 'Informe o e-mail.' })
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: 'Informe um e-mail válido.' }).max(254));

/** At least 8 characters, one letter and one number. */
export const password = () =>
  z
    .string({ error: 'Informe a senha.' })
    .min(8, 'A senha precisa ter pelo menos 8 caracteres.')
    .max(128, 'A senha pode ter no máximo 128 caracteres.')
    .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'A senha precisa ter letras e números.');

export const registerSchema = z.object({
  name: requiredText(120, 'Nome'),
  email: email(),
  password: password(),
  organizationName: requiredText(120, 'Nome da empresa'),
});
export type RegisterInput = z.input<typeof registerSchema>;

export const loginSchema = z.object({
  email: email(),
  password: z.string().min(1, 'Informe a senha.').max(128),
});
export type LoginInput = z.input<typeof loginSchema>;

export const forgotPasswordSchema = z.object({ email: email() });
export type ForgotPasswordInput = z.input<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  token: z.string().min(20, 'Link de recuperação inválido.').max(200),
  password: password(),
});
export type ResetPasswordInput = z.input<typeof resetPasswordSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Informe a senha atual.').max(128),
    newPassword: password(),
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    message: 'A nova senha precisa ser diferente da atual.',
    path: ['newPassword'],
  });
export type ChangePasswordInput = z.input<typeof changePasswordSchema>;

export const updateProfileSchema = z.object({
  name: requiredText(120, 'Nome'),
  timezone: z.string().min(1).max(64).optional(),
  organizationName: requiredText(120, 'Nome da empresa').optional(),
});
export type UpdateProfileInput = z.input<typeof updateProfileSchema>;

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  timezone: string;
}

export interface AuthOrganization {
  id: string;
  name: string;
  currency: string;
  timezone: string;
  role: string;
}

export interface AuthResponse {
  accessToken: string;
  expiresIn: number;
  user: AuthUser;
  organization: AuthOrganization;
}
