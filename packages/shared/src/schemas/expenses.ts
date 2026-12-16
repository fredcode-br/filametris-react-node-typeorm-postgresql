import { z } from 'zod';
import { listQuerySchema } from '../common.js';
import { EXPENSE_DISPLAY_STATUSES, PAYMENT_METHODS, RECURRENCE_FREQUENCIES } from '../enums.js';
import {
  isoDate,
  money,
  optionalIsoDate,
  optionalText,
  optionalUuid,
  requiredText,
  uuid,
} from '../primitives.js';

export const expenseCategorySchema = z.object({
  name: requiredText(80, 'Nome'),
  parentId: optionalUuid(),
});
export type ExpenseCategoryInput = z.input<typeof expenseCategorySchema>;

const expenseBase = {
  description: requiredText(200, 'Descrição'),
  categoryId: uuid(),
  subcategoryId: optionalUuid(),
  supplierName: optionalText(120),
  amount: money({ greaterThan: '0' }),
  paymentMethod: z.preprocess(
    (v) => (v === '' ? null : v),
    z.enum(PAYMENT_METHODS).nullable().default(null),
  ),
  notes: optionalText(),
};

export const expenseSchema = z
  .object({
    ...expenseBase,
    expenseDate: isoDate(),
    dueDate: optionalIsoDate(),
    paidAt: optionalIsoDate(),
    status: z.enum(['pending', 'paid', 'cancelled']).default('pending'),
    receiptFileId: optionalUuid(),
  })
  .refine((v) => v.status !== 'paid' || !!v.paidAt, {
    message: 'Informe a data de pagamento.',
    path: ['paidAt'],
  });
export type ExpenseInput = z.input<typeof expenseSchema>;

export const markExpensePaidSchema = z.object({
  paidAt: isoDate(),
  paymentMethod: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.enum(PAYMENT_METHODS).optional(),
  ),
});
export type MarkExpensePaidInput = z.input<typeof markExpensePaidSchema>;

export const expenseListQuerySchema = listQuerySchema.extend({
  status: z.enum(EXPENSE_DISPLAY_STATUSES).optional(),
  categoryId: z.uuid().optional(),
  subcategoryId: z.uuid().optional(),
  supplier: z.string().trim().max(120).optional(),
  from: isoDate().optional(),
  to: isoDate().optional(),
  recurrenceId: z.uuid().optional(),
});
export type ExpenseListQuery = z.infer<typeof expenseListQuerySchema>;

export const expenseRecurrenceSchema = z
  .object({
    ...expenseBase,
    frequency: z.enum(RECURRENCE_FREQUENCIES),
    interval: z.coerce.number().int().min(1, 'Mínimo 1.').max(52, 'Máximo 52.').default(1),
    startDate: isoDate(),
    endDate: optionalIsoDate(),
    isActive: z.boolean().default(true),
  })
  .refine((v) => !v.endDate || v.endDate >= v.startDate, {
    message: 'A data final precisa ser igual ou posterior à inicial.',
    path: ['endDate'],
  });
export type ExpenseRecurrenceInput = z.input<typeof expenseRecurrenceSchema>;
