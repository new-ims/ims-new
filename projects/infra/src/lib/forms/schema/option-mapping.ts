import type { OptionKey } from './options';

export interface OptionMapping<Item, Value> {
  readonly value: (item: Item) => Value;
  readonly label: (item: Item) => string;
  readonly key?: (value: Value) => OptionKey;
}

export function createOptionMapping<Item, Value>(
  mapping: Required<OptionMapping<Item, Value>>,
): Required<OptionMapping<Item, Value>> {
  return mapping;
}
