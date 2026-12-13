import { LogicFn, SchemaPath, validate } from '@angular/forms/signals';

const CURRENCY_DECIMALS = 2;

function preciseRound(num: number, decimals: number): number {
  const sign = num >= 0 ? 1 : -1;
  const factor = Math.pow(10, decimals);
  return Number((Math.round(num * factor + sign * 0.001) / factor).toFixed(decimals));
}

function isWithinMaxCurrency(value: number, max: number): boolean {
  const maxCurrencyValue = preciseRound(max, CURRENCY_DECIMALS);
  return maxCurrencyValue >= 0 ? value <= maxCurrencyValue : value >= maxCurrencyValue && value <= 0;
}

export function validateMaxCurrency(
  path: SchemaPath<number | null>,
  max: number | LogicFn<number | null, number>,
  message: string = 'max Currency invalid',
): void {
  validate(path, (ctx) => {
    const value = ctx.value();
    const maxValue = typeof max === 'number' ? max : max(ctx);
    if (value === null || max === null || max === undefined) return null;
    if (isWithinMaxCurrency(value, maxValue)) return null;
    const error = { kind: 'maxCurrency', message };
    return error;
  });
}
