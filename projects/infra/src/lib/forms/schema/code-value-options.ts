import { Model } from '@common/models';
import { createOptionMapping } from './option-mapping';

export type SelectValue = string | Model.CodeValue;

export const codeValueOptions = createOptionMapping({
  value: (item: Model.CodeValue) => item,
  label: (item) => item.value,
  key: (value) => value.code,
});

export const codeValueCodeOptions = createOptionMapping({
  value: (item: Model.CodeValue) => item.code,
  label: (item) => item.value,
  key: (code) => code,
});

export function getCodeValueKey(value: unknown): number | undefined {
  return typeof value === 'object' && value !== null && 'code' in value &&
    typeof value.code === 'number' && !Number.isNaN(value.code)
    ? value.code
    : undefined;
}
