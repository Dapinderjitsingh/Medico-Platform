
import { z } from 'zod';

export const registerSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100),
    email: z.string().email().toLowerCase(),
    password: z
      .string()
      .trim()
      .min(8)
      .regex(/[A-Z]/, 'Must contain uppercase')
      .regex(/[0-9]/, 'Must contain number'),

    role: z.enum(['patient', 'doctor']).default('patient'),

    phone: z.string().optional(),

    // Doctor-specific fields
    specialization: z.string().optional(),
    licenseNumber: z.string().optional(),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email().toLowerCase(),
    password: z.string().min(1),

    // Selected login role
    role: z.enum(['patient', 'doctor']).default('patient'),
  }),
});

export const forgotPasswordSchema = z.object({
  body: z.object({
    email: z.string().email().toLowerCase(),
  }),
});

export const resetPasswordSchema = z.object({
  body: z.object({
    password: z
      .string()
      .trim()
      .min(8)
      .regex(/[A-Z]/, 'Must contain uppercase')
      .regex(/[0-9]/, 'Must contain number'),
  }),
  params: z.object({ token: z.string() }),
});

export const oauthExchangeSchema = z.object({
  body: z.object({
    code: z.string().min(1),
  }),
});
