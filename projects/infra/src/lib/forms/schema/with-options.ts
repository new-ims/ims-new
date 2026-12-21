import { createMetadataKey, LogicFn, metadata, PathKind, SchemaPath, SchemaPathRules } from '@angular/forms/signals';
import { Model } from '@common/models';
import { ProcessConfig } from '../../services/configuration/config.model';
import { getLookup } from '../../services/lookups/get-lookup';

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

export function withLookupOptions<
  T,
  K extends PathKind,
  P extends Model.BaseProcess,
  LookupKey extends keyof Lookup,
  Lookup extends Record<string, unknown> & Record<LookupKey, readonly FieldOption<NoInfer<NonNullable<T>>>[]>,
>(
  path: SchemaPath<T, SchemaPathRules.Supported, K>,
  config: ProcessConfig<P, Lookup>,
  lookupKey: LookupKey,
): void {
  withOptions(path, getLookup(config, lookupKey));
}
