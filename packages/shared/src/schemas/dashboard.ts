import { z } from 'zod';
import { isoDate } from '../primitives.js';

export const dashboardQuerySchema = z
  .object({ from: isoDate(), to: isoDate() })
  .refine((v) => v.from <= v.to, { message: 'Período inválido.', path: ['to'] });
export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;
