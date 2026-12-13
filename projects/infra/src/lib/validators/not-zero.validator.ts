import { SchemaPath, validate } from '@angular/forms/signals';

export function validateNotZero(
  path: SchemaPath<string | number | null>,
  message = 'הערך לא יכול להיות 0',
): void {
  validate(path, (ctx) => {
    const value = Number(ctx.value());
    if (Number.isFinite(value) && value !== 0) return null;
    return { kind: 'notZero', message };
  });
}
