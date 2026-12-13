import { SchemaPath, validate } from '@angular/forms/signals';

export function validateGreaterThanZero(
  path: SchemaPath<string | number | null>,
  message = 'הערך חייב להיות גדול מ - 0',
): void {
  validate(path, (ctx) => {
    if (Number(ctx.value()) > 0) return null;
    return { kind: 'greaterThanZero', message };
  });
}
