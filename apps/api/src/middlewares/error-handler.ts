import { CalcError } from '@filametris/calc-engine';
import type { ApiErrorBody } from '@filametris/shared';
import type { NextFunction, Request, Response } from 'express';
import { QueryFailedError } from 'typeorm';
import { ZodError } from 'zod';
import { AppError, fromCalcError, validationError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  if (err instanceof ZodError) return validationError(err);
  if (err instanceof CalcError) return fromCalcError(err);
  if (err instanceof QueryFailedError) {
    const code = (err as QueryFailedError & { driverError?: { code?: string } }).driverError?.code;
    if (code === '23505')
      return new AppError(409, 'DUPLICATE', 'Já existe um registro com esses dados.');
    if (code === '23503') {
      return new AppError(
        409,
        'IN_USE',
        'Este registro está vinculado a outros dados e não pode ser removido. Arquive-o.',
      );
    }
    if (code === '23514')
      return new AppError(
        422,
        'CONSTRAINT',
        'Os valores informados violam uma regra de integridade.',
      );
    if (code === '22P02') return new AppError(400, 'BAD_REQUEST', 'Parâmetro inválido.');
  }
  const e = err as { type?: string; status?: number };
  if (e?.type === 'entity.parse.failed')
    return new AppError(400, 'BAD_JSON', 'Corpo da requisição inválido.');
  if (e?.type === 'entity.too.large')
    return new AppError(413, 'PAYLOAD_TOO_LARGE', 'Requisição muito grande.');
  return new AppError(500, 'INTERNAL_ERROR', 'Ocorreu um erro inesperado. Tente novamente.');
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const appError = toAppError(err);
  if (appError.status >= 500) {
    logger.error({ err, reqId: req.id }, 'Unhandled error');
  }
  const body: ApiErrorBody = {
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.details
        ? { details: appError.details as ApiErrorBody['error']['details'] }
        : {}),
    },
  };
  res.status(appError.status).json(body);
}

export function notFoundHandler(_req: Request, res: Response): void {
  res
    .status(404)
    .json({ error: { code: 'NOT_FOUND', message: 'Rota não encontrada.' } } satisfies ApiErrorBody);
}
