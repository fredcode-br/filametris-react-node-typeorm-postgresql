import { z } from 'zod';
import { booleanish } from './primitives.js';

export const SORT_ORDERS = ['asc', 'desc'] as const;

/** Standard list query: pagination, sorting, search and archived filter. */
export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.string().max(50).optional(),
  order: z.enum(SORT_ORDERS).default('asc'),
  search: z.string().trim().max(200).optional(),
  archived: booleanish().optional(),
});
export type ListQuery = z.infer<typeof listQuerySchema>;

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: { path: string; message: string }[] | Record<string, unknown>;
  };
}

export const idParamsSchema = z.object({ id: z.uuid({ error: 'Identificador inválido.' }) });
