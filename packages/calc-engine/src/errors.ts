export type CalcErrorCode =
  | 'INVALID_INPUT'
  | 'NEGATIVE_VALUE'
  | 'DIVISION_BY_ZERO'
  | 'INVALID_PERCENTAGE'
  | 'INVALID_DENOMINATOR'
  | 'INCOMPATIBLE_UNITS';

/** Error raised by the calculation engine. `message` is user-facing (pt-BR). */
export class CalcError extends Error {
  readonly code: CalcErrorCode;
  readonly field?: string;

  constructor(code: CalcErrorCode, message: string, field?: string) {
    super(message);
    this.name = 'CalcError';
    this.code = code;
    this.field = field;
  }
}
