import { z } from 'zod'

const password = z
  .string({ error: 'Password is required.' })
  .min(12, 'Password must be at least 12 characters.')
  .max(128, 'Password must be at most 128 characters.')

export const signupSchema = z.object({
  email: z
    .string({ error: 'Email is required.' })
    .trim()
    .max(254, 'Email must be at most 254 characters.')
    .pipe(z.email('Email must be a valid email address.')),
  password,
  name: z
    .string({ error: 'Name is required.' })
    .trim()
    .min(1, 'Name is required.')
    .max(100, 'Name must be at most 100 characters.'),
})

export const loginSchema = z.object({
  email: z.string({ error: 'Email is required.' }).trim().min(1, 'Email is required.').max(254),
  password: z.string({ error: 'Password is required.' }).min(1, 'Password is required.').max(128),
})
