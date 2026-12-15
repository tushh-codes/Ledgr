import { z } from 'zod';
import { MAX_NAME_LENGTH, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '../constants/domain.js';

export const EmailSchema = z
  .string()
  .trim()
  .min(1, 'auth.validation.emailRequired')
  .email('auth.validation.emailInvalid');

export const PasswordInputSchema = z
  .string()
  .min(1, 'auth.validation.passwordRequired')
  .max(MAX_PASSWORD_LENGTH, 'auth.validation.passwordTooLong');

export const StrongPasswordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, 'auth.validation.passwordMinLength')
  .max(MAX_PASSWORD_LENGTH, 'auth.validation.passwordTooLong');

export const LoginSchema = z.object({
  email: EmailSchema,
  password: PasswordInputSchema,
});
export type LoginInput = z.infer<typeof LoginSchema>;

export const SignupSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, 'auth.validation.fullNameRequired')
    .max(MAX_NAME_LENGTH, 'auth.validation.fullNameTooLong'),
  email: EmailSchema,
  password: StrongPasswordSchema,
});
export type SignupInput = z.infer<typeof SignupSchema>;

export const ForgotPasswordSchema = z.object({
  email: EmailSchema,
});
export type ForgotPasswordInput = z.infer<typeof ForgotPasswordSchema>;

export const ResetPasswordSchema = z
  .object({
    password: StrongPasswordSchema,
    confirmPassword: z.string().min(1, 'auth.validation.confirmPasswordRequired'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'auth.validation.passwordsDoNotMatch',
  });
export type ResetPasswordInput = z.infer<typeof ResetPasswordSchema>;
