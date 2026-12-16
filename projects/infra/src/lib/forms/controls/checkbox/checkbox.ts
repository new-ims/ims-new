import { Component, model } from '@angular/core';
import { FormCheckboxControl } from '@angular/forms/signals';
import { ControlBase } from '../control-base';

@Component({
  selector: 'ims-checkbox',
  templateUrl: './checkbox.html',
  styleUrl: './checkbox.scss',
})
export class Checkbox extends ControlBase implements FormCheckboxControl {
  readonly checked = model(false);
}
