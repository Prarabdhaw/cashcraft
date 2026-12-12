import { z } from 'zod';
import { CATEGORIES, PAYMENT_METHODS, RECURRENCE } from './categories.js';

export const date = z.string().regex(/^(19|20)\d\d-\d\d-\d\d$/, 'Use YYYY-MM-DD').refine((s) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}, 'Not a real date');

export const transaction = z.strictObject({
  type: z.enum(['income', 'expense']),
  amount: z.number().positive().max(9_999_999_999.99)
    .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-4, 'At most 2 decimal places'),
  category: z.string(),
  payment_method: z.enum(PAYMENT_METHODS).nullish(),
  date,
  notes: z.string().trim().max(500).nullish(),
  recurrence_hint: z.enum(RECURRENCE).default('one-time'),
}).refine((t) => CATEGORIES[t.type].includes(t.category), {
  message: 'Category does not match the transaction type', path: ['category'],
});

export const listQuery = z.object({
  from: date.optional(),
  to: date.optional(),
  type: z.enum(['income', 'expense']).optional(),
  category: z.string().max(32).optional(),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
});

export const id = z.coerce.number().int().positive();
