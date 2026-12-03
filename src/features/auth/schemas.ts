import { z } from 'zod'

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,20}$/, { error: '3–20 characters: letters, numbers or _' })

export const fullNameSchema = z
  .string()
  .trim()
  .min(1, { error: 'Enter your name' })
  .max(60, { error: 'Max 60 characters' })

const email = z.email({ error: 'Enter a valid email' })
const password = z.string().min(8, { error: 'At least 8 characters' })

export const loginSchema = z.object({ email, password: z.string().min(1, { error: 'Enter your password' }) })
export const signupSchema = z.object({ fullName: fullNameSchema, username: usernameSchema, email, password })
export const forgotSchema = z.object({ email })
export const newPasswordSchema = z
  .object({ password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { error: 'Passwords do not match', path: ['confirm'] })
