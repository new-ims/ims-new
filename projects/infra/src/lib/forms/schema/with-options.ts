import { createMetadataKey, LogicFn, metadata, PathKind, SchemaPath, SchemaPathRules } from '@angular/forms/signals';
import { Model } from '@common/models';
import { ProcessConfig } from '../../services/configuration/config.model';
import { getLookup } from '../../services/lookups/get-lookup';
import { FieldOption, FieldOptions, toFieldOptions } from './options';
import type { OptionMapping } from './option-mapping';

type OptionsSource<T, Item, K extends PathKind> = readonly Item[] | LogicFn<T, readonly Item[], K>;
type LookupWithItems<Key extends PropertyKey, Item> = Record<string, unknown> & Record<Key, readonly Item[]>;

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
    return { ...mapped, key: (value: unknown) => mapped.key(value as NonNullable<T>) };
  });
}

export function withLookupOptions<
  T,
  K extends PathKind,
  P extends Model.BaseProcess,
  LookupKey extends keyof Lookup,
  Lookup extends LookupWithItems<LookupKey, FieldOption<NoInfer<NonNullable<T>>>>,
>(
  path: SchemaPath<T, SchemaPathRules.Supported, K>,
  config: ProcessConfig<P, Lookup>,
  lookupKey: LookupKey,
): void;
export function withLookupOptions<
  T,
  K extends PathKind,
  P extends Model.BaseProcess,
  LookupKey extends keyof Lookup,
  Lookup extends LookupWithItems<LookupKey, unknown>,
>(
  path: SchemaPath<T, SchemaPathRules.Supported, K>,
  config: ProcessConfig<P, Lookup>,
  lookupKey: LookupKey,
  mapping: OptionMapping<Lookup[LookupKey][number], NoInfer<NonNullable<T>>>,
): void;
export function withLookupOptions<
  T,
  K extends PathKind,
  P extends Model.BaseProcess,
  LookupKey extends keyof Lookup,
  Lookup extends LookupWithItems<LookupKey, unknown>,
>(
  path: SchemaPath<T, SchemaPathRules.Supported, K>,
  config: ProcessConfig<P, Lookup>,
  lookupKey: LookupKey,
  mapping?: OptionMapping<Lookup[LookupKey][number], NonNullable<T>>,
): void {
  const options = getLookup(config, lookupKey);
  if (mapping) {
    withOptions(path, options, mapping);
  } else {
    withOptions(path, options as () => readonly FieldOption<NonNullable<T>>[]);
  }
}
