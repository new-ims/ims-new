import { LogicFn, SchemaPath, validate } from '@angular/forms/signals';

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

    const error = { kind: 'maxTotal',  message: 'test' };
    return error;
  });
}
