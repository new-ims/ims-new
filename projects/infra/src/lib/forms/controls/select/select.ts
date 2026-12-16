import { Component, computed, input, model } from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';
import { Model } from '@common/models';
import { ControlBase } from '../control-base';

export type SelectValue = string | Model.CodeValue;

export interface SelectOption<T extends SelectValue> {
  readonly value: T;
  readonly label: string;
}

@Component({
  selector: 'ims-select',
  templateUrl: './select.html',
  styleUrl: './select.scss',
})
export class Select<T extends SelectValue> extends ControlBase implements FormValueControl<T | null> {
  readonly value = model<T | null>(null);
  readonly options = input.required<readonly SelectOption<T>[]>();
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
