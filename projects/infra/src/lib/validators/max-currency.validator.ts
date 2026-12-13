import { LogicFn, SchemaPath, ValidationError, validate } from '@angular/forms/signals';

const CURRENCY_DECIMALS = 2;

export const MAX_CURRENCY_ERROR_KIND = 'maxCurrency';

export interface MaxCurrencyError extends ValidationError {
  readonly kind: typeof MAX_CURRENCY_ERROR_KIND;
  readonly max: number;
}

export type MaxCurrencyLimit = number | null | undefined | LogicFn<number | null, number | null | undefined>;

function preciseRound(num: number, decimals: number): number {
  const sign = num >= 0 ? 1 : -1;
  const factor = Math.pow(10, decimals);
  return Number((Math.round(num * factor + sign * 0.001) / factor).toFixed(decimals));
}

function isWithinMaxCurrency(value: number, max: number): boolean {
  const maxCurrencyValue = preciseRound(max, CURRENCY_DECIMALS);
  return maxCurrencyValue >= 0 ? value <= maxCurrencyValue : value >= maxCurrencyValue && value <= 0;
}

export function validateMaxCurrency(path: SchemaPath<number | null>, max: MaxCurrencyLimit): void {
  validate(path, (ctx) => {
    const value = ctx.value();
    const limit = typeof max === 'function' ? max(ctx) : max;
    if (value === null || limit === null || limit === undefined) return null;
    if (isWithinMaxCurrency(value, limit)) return null;
    const error: MaxCurrencyError = { kind: MAX_CURRENCY_ERROR_KIND, max: limit };
    return error;
  });
}
