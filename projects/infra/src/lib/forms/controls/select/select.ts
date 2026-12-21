import { Component, computed, inject, input, model } from '@angular/core';
import { FORM_FIELD, FormValueControl } from '@angular/forms/signals';
import { Model } from '@common/models';
import { FIELD_OPTIONS, FieldOption } from '../../schema/with-options';
import { ControlBase } from '../control-base';

export type SelectValue = string | Model.CodeValue;
export type SelectOption<T extends SelectValue> = FieldOption<T>;

@Component({
  selector: 'ims-select',
  templateUrl: './select.html',
  styleUrl: './select.scss',
})
export class Select<T extends SelectValue> extends ControlBase implements FormValueControl<T | null> {
  readonly #field = inject(FORM_FIELD, { self: true });
  readonly value = model<T | null>(null);
  readonly options = computed(() => {
    // Field metadata does not retain the field's generic value type.
    return (this.#field.state().metadata(FIELD_OPTIONS)?.() ?? []) as readonly SelectOption<T>[];
  });
  readonly emptyLabel = input<string | null>(null);
  readonly unlistedValue = computed(() => {
    const current = this.value();
    return current !== null && this.options().length > 0 && !this.options().some((option) => this.isSelected(option.value))
      ? current
      : null;
  });

  isSelected(option: T): boolean {
    const current = this.value();
    if (typeof current === 'string' || typeof option === 'string') {
      return current === option;
    }
    return current !== null && current.code === option.code;
  }

  displayValue(value: T): string {
    return typeof value === 'string' ? value : value.value;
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
    this.value.set(option.value);
  }
}
