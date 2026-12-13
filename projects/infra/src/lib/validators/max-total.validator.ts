import { LogicFn, SchemaPath, ValidationError, validate } from '@angular/forms/signals';

export const MAX_TOTAL_ERROR_KIND = 'maxTotal';

export interface MaxTotalError extends ValidationError {
  readonly kind: typeof MAX_TOTAL_ERROR_KIND;
  readonly max: number;
  readonly total: number;
}

export type MaxTotalLimit = number | null | undefined | LogicFn<number | null, number | null | undefined>;

export interface MaxTotalOptions {
  readonly when?: LogicFn<number | null, boolean>;
}

export function validateMaxTotal<TItem>(
  fieldPath: SchemaPath<number | null>,
  listPath: SchemaPath<readonly TItem[]>,
  selectValue: (item: TItem) => number | null | undefined,
  maxTotal: MaxTotalLimit,
  options?: MaxTotalOptions,
): void {
  validate(fieldPath, (ctx) => {
    if (options?.when && !options.when(ctx)) return null;
    const max = typeof maxTotal === 'function' ? maxTotal(ctx) : maxTotal;
    if (max === null || max === undefined) return null;

    const total = ctx.valueOf(listPath).reduce<number>((sum, item) => sum + (selectValue(item) || 0), 0);
    if (total <= max) return null;

    const error: MaxTotalError = { kind: MAX_TOTAL_ERROR_KIND, max, total };
    return error;
  });
}
