import { type CalcError } from '@filametris/calc-engine';
import { type ZodError } from 'zod';

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, 'BAD_REQUEST', message, details);
export const unauthorized = (message = 'Sessão expirada. Entre novamente.') =>
  new AppError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'Você não tem permissão para esta ação.') =>
  new AppError(403, 'FORBIDDEN', message);
export const notFound = (message = 'Registro não encontrado.') =>
  new AppError(404, 'NOT_FOUND', message);
export const conflict = (message: string, details?: unknown) =>
  new AppError(409, 'CONFLICT', message, details);
export const unprocessable = (message: string, details?: unknown) =>
  new AppError(422, 'BUSINESS_RULE', message, details);

export function validationError(err: ZodError): AppError {
  return new AppError(
    422,
    'VALIDATION_ERROR',
    'Alguns campos estão inválidos. Confira e tente novamente.',
    err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
  );
}

export function fromCalcError(err: CalcError): AppError {
  return new AppError(
    422,
    `CALC_${err.code}`,
    err.message,
    err.field ? [{ path: err.field, message: err.message }] : undefined,
  );
}
