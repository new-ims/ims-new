import { createMetadataKey, LogicFn, metadata, PathKind, SchemaPath, SchemaPathRules } from '@angular/forms/signals';
import { FieldOption, FieldOptions, toFieldOptions } from './options';
import type { OptionMapping } from './option-mapping';

// Defines what can supply options: an array of items or logic that resolves to one.
type OptionsSource<T, Item, K extends PathKind> = readonly Item[] | LogicFn<T, readonly Item[], K>;

export const FIELD_OPTIONS = createMetadataKey<FieldOptions<unknown>>();

export function withOptions<T, K extends PathKind = PathKind.Root>(
  path: SchemaPath<T, SchemaPathRules.Supported, K>,
  options: OptionsSource<T, FieldOption<NoInfer<NonNullable<T>>>, K>,
): void;
export function withOptions<T, Item, K extends PathKind = PathKind.Root>(
  path: SchemaPath<T, SchemaPathRules.Supported, K>,
  options: OptionsSource<T, Item, K>,
  mapping: OptionMapping<Item, NoInfer<NonNullable<T>>>,
): void;
export function withOptions<T, Item, K extends PathKind>(
  path: SchemaPath<T, SchemaPathRules.Supported, K>,
  options: OptionsSource<T, Item, K>,
  mapping?: OptionMapping<Item, NonNullable<T>>,
): void {
  metadata(path, FIELD_OPTIONS, (context) => {
    const items = typeof options === 'function' ? options(context) : options;
    const mapped = mapping
      ? toFieldOptions(items, mapping)
      : toFieldOptions(items as readonly FieldOption<NonNullable<T>>[]);
    return { ...mapped, keySelector: (value: unknown) => mapped.keySelector(value as NonNullable<T>) };
  });
}
