import { Component, computed, inject, input, model } from '@angular/core';
import { FORM_FIELD, FormValueControl } from '@angular/forms/signals';
import { FieldOptions, KeyedFieldOption } from '../../schema/options';
import { FIELD_OPTIONS } from '../../schema/with-options';
import { ControlBase } from '../control-base';

export type { SelectValue } from '../../schema/code-value-options';
export type SelectOption<T> = KeyedFieldOption<T>;

@Component({
  selector: 'ims-select',
  templateUrl: './select.html',
  styleUrl: './select.scss',
})
export class Select<T> extends ControlBase implements FormValueControl<T | null> {
  readonly #field = inject(FORM_FIELD, { self: true });
  readonly value = model<T | null>(null);
  // Field metadata does not retain the field's generic value type.
  readonly #fieldOptions = computed(() =>
    this.#field.state().metadata(FIELD_OPTIONS)?.() as FieldOptions<T> | undefined,
  );
  readonly options = computed(() => this.#fieldOptions()?.options ?? []);
  readonly emptyLabel = input<string | null>(null);
  readonly unlistedValue = computed(() => {
    const current = this.value();
    const fieldOptions = this.#fieldOptions();
    if (current === null || !fieldOptions?.options.length) return null;
    const key = fieldOptions.keySelector(current);
    return fieldOptions.options.some((option) => option.key === key) ? null : { value: current };
  });

  isSelected(option: SelectOption<T>): boolean {
    const current = this.value();
    return current !== null && this.#fieldOptions()?.keySelector(current) === option.key;
  }

  displayValue(value: T): string {
    if (typeof value === 'string' || typeof value === 'number') return String(value);
    if (typeof value === 'object' && value !== null && 'value' in value && typeof value.value === 'string') {
      return value.value;
    }
    return String(this.#fieldOptions()?.keySelector(value));
  }

  selectValue(index: string): void {
    if (index === '' && this.emptyLabel() !== null) {
      this.value.set(null);
      return;
    }
    const position = Number(index);
    const option = this.options()[position];
    if (!Number.isInteger(position) || String(position) !== index || !option) {
      throw new Error(`Unknown selection: ${index}`);
    }
    if (!this.isSelected(option)) {
      this.value.set(option.value);
    }
  }
}
