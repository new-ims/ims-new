import {
  MaybeSchemaPathTree,
  PathKind,
  SchemaPath,
  SchemaPathRules,
  validateTree,
} from '@angular/forms/signals';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

type DateFieldKey<T> = {
  [K in keyof T]: T[K] extends string | number | Date | null | undefined ? K : never;
}[keyof T];

interface DateRangeRuleOptions<T> {
  startKey: DateFieldKey<T>;
  endKey: DateFieldKey<T>;
  startMessage?: string;
  endMessage?: string;
}

type SignalSchemaPathTree<T extends object> = SchemaPath<T, SchemaPathRules.Supported> & {
  [K in keyof T]: MaybeSchemaPathTree<T[K], PathKind.Child>;
};

function parseDateSafe(val: unknown): number | null {
  if (val == null || val === '') return null;
  if (val instanceof Date) {
    const ms = val.getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (typeof val === 'string') {
    const ms = Date.parse(val);
    return Number.isNaN(ms) ? null : ms;
  }
  return null;
}

export function validateDateRange<T extends object>(
  path: SignalSchemaPathTree<T>,
  options: DateRangeRuleOptions<T>
) {
  const startPath = (path as Record<string, SchemaPath<unknown>>)[
    options.startKey as string
  ];
  const endPath = (path as Record<string, SchemaPath<unknown>>)[
    options.endKey as string
  ];

  validateTree(path, (ctx) => {
    const startMs = parseDateSafe(ctx.valueOf(startPath));
    const endMs = parseDateSafe(ctx.valueOf(endPath));

    if (startMs === null || endMs === null) return null;

    const startDay = Math.floor(startMs / MILLISECONDS_PER_DAY);
    const endDay = Math.floor(endMs / MILLISECONDS_PER_DAY);

    if (startDay > endDay) {
      return [
        {
          kind: 'endDateBeforeStartDate',
          fieldTree: ctx.fieldTreeOf(endPath),
          message: options.endMessage ?? 'תאריך סיום לא יכול להיות לפני תאריך התחלה',
        },
        {
          kind: 'startDateAfterEndDate',
          fieldTree: ctx.fieldTreeOf(startPath),
          message: options.startMessage ?? 'תאריך התחלה לא יכול להיות אחרי תאריך סיום',
        },
      ];
    }

    return null;
  });
}