import { Component, model } from '@angular/core';
import { FormValueControl, transformedValue } from '@angular/forms/signals';
import { ControlBase } from '../control-base';

@Component({
  selector: 'ims-date-input',
  templateUrl: './date-input.html',
  styleUrl: './date-input.scss',
})
export class DateInput extends ControlBase implements FormValueControl<number | null> {
  readonly value = model<number | null>(null);
  readonly rawValue = transformedValue(this.value, {
    format: (value) => ({
      text: value === null ? '' : new Date(value).toISOString().slice(0, 10),
      timestamp: value,
      invalid: false,
    }),
    parse: (raw) => {
      if (raw.invalid) return { error: { kind: 'parse' } };
      if (raw.text === '') return { value: null };
      return raw.timestamp !== null && Number.isFinite(raw.timestamp)
        ? { value: raw.timestamp }
        : { error: { kind: 'parse' } };
    },
  });

  setDate(control: HTMLInputElement): void {
    this.rawValue.set({
      text: control.value,
      timestamp: control.valueAsNumber,
      invalid: control.validity.badInput,
    });
  }
}
