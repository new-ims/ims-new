import { Component, input, model } from '@angular/core';
import { FormValueControl, transformedValue } from '@angular/forms/signals';
import { ControlBase } from '../control-base';

@Component({
  selector: 'ims-number-input',
  templateUrl: './number-input.html',
  styleUrl: './number-input.scss',
})
export class NumberInput extends ControlBase implements FormValueControl<number | null> {
  readonly value = model<number | null>(null);
  readonly step = input<number | 'any'>('any');
  readonly min = input<number | undefined>(undefined);
  readonly max = input<number | undefined>(undefined);
  readonly rawValue = transformedValue(this.value, {
    format: (value) => ({ text: value === null ? '' : String(value), invalid: false }),
    parse: (raw) => {
      if (raw.invalid) return { error: { kind: 'parse' } };
      if (raw.text === '') return { value: null };
      const value = Number(raw.text);
      return Number.isFinite(value) ? { value } : { error: { kind: 'parse' } };
    },
  });

  setNumber(control: HTMLInputElement): void {
    this.rawValue.set({ text: control.value, invalid: control.validity.badInput });
  }
}
