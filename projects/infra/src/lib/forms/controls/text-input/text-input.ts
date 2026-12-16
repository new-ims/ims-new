import { Component, model } from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';
import { ControlBase } from '../control-base';

@Component({
  selector: 'ims-text-input',
  templateUrl: './text-input.html',
  styleUrl: './text-input.scss',
})
export class TextInput extends ControlBase implements FormValueControl<string> {
  readonly value = model('');
}
