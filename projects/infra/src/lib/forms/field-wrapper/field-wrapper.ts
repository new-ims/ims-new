import { Component, input } from '@angular/core';

@Component({
  selector: 'ims-field-wrapper',
  templateUrl: './field-wrapper.html',
  styleUrl: './field-wrapper.scss',
  host: { '[class.inline]': 'inline()' },
})
export class FieldWrapper {
  readonly label = input.required<string>();
  readonly inline = input(false);
}
