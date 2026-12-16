import { Component, input, model } from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';
import { ControlBase } from '../control-base';

@Component({
  selector: 'ims-text-area',
  templateUrl: './text-area.html',
  styleUrl: './text-area.scss',
})
export class TextArea extends ControlBase implements FormValueControl<string> {
  readonly value = model('');
  readonly rows = input(4);
}
