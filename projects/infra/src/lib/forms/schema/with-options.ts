import { createMetadataKey, LogicFn, metadata, PathKind, SchemaPath, SchemaPathRules } from '@angular/forms/signals';

export interface FieldOption<T> {
  readonly value: T;
  readonly label: string;
}

export const FIELD_OPTIONS = createMetadataKey<readonly FieldOption<unknown>[]>();

export function withOptions<T, K extends PathKind = PathKind.Root>(
  path: SchemaPath<T, SchemaPathRules.Supported, K>,
  options: readonly FieldOption<NoInfer<NonNullable<T>>>[] |
    LogicFn<T, readonly FieldOption<NoInfer<NonNullable<T>>>[], K>,
): void {
  metadata(path, FIELD_OPTIONS, typeof options === 'function' ? options : () => options);
}
