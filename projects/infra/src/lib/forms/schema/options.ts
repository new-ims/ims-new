import { getCodeValueKey } from './code-value-options';
import type { OptionMapping } from './option-mapping';

export type OptionKey = string | number;

type KeySelector<T> = (value: T) => OptionKey;

export interface FieldOption<T> {
  readonly value: T;
  readonly label: string;
}

export interface KeyedFieldOption<T> extends FieldOption<T> {
  readonly key: OptionKey;
}

export interface FieldOptions<T> {
  readonly options: readonly KeyedFieldOption<T>[];
  readonly keySelector: KeySelector<T>;
}

// Provides a default key function for option values.
const defaultKey: KeySelector<unknown> = (value: unknown): OptionKey => {
  if (typeof value === 'string' || (typeof value === 'number' && !Number.isNaN(value))) {
    return value;
  }
  const code = getCodeValueKey(value);
  if (code !== undefined) {
    return code;
  }
  throw new Error('An option key function is required for this value.');
}

// Converts an array of items into structured field options, applying an optional mapping and ensuring unique keys.
export function toFieldOptions<Value>(items: readonly FieldOption<Value>[]): FieldOptions<Value>;
export function toFieldOptions<Item, Value>(
  items: readonly Item[],
  mapping: OptionMapping<Item, Value>,
): FieldOptions<Value>;
export function toFieldOptions<Item, Value>(
  items: readonly Item[],
  mapping?: OptionMapping<Item, Value>,
): FieldOptions<Value> {
  const key = mapping?.key ?? defaultKey;
  const keys = new Set<OptionKey>();
  const options = items.map((item) => {
    const option = mapping
      ? { value: mapping.value(item), label: mapping.label(item) }
      : item as FieldOption<Value>;
    const optionKey = key(option.value);
    if (typeof optionKey !== 'string' && (typeof optionKey !== 'number' || Number.isNaN(optionKey))) {
      throw new Error('An option key must be a string or a number other than NaN.');
    }
    if (keys.has(optionKey)) {
      throw new Error(`Duplicate option key: ${String(optionKey)}`);
    }
    keys.add(optionKey);
    return { ...option, key: optionKey };
  });
  return { options, keySelector: key };
}
