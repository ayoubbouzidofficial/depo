import { z } from 'zod'

// Error messages are translation keys; the UI shows them with t().
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,20}$/, { error: 'errors.usernameFormat' })

export const fullNameSchema = z
  .string()
  .trim()
  .min(1, { error: 'errors.name' })
  .max(60, { error: 'errors.nameLength' })

const email = z.email({ error: 'errors.email' })
const password = z.string().min(8, { error: 'errors.passwordLength' })

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, { error: 'errors.identifierRequired' }),
  password: z.string().min(1, { error: 'errors.passwordRequired' }),
})
export const signupSchema = z.object({ fullName: fullNameSchema, username: usernameSchema, email, password })
export const forgotSchema = z.object({ email })
export const newPasswordSchema = z
  .object({ password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { error: 'errors.passwordMatch', path: ['confirm'] })
