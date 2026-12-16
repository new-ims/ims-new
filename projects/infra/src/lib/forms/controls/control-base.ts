import { Directive, ElementRef, input, output, viewChild } from '@angular/core';

@Directive()
export abstract class ControlBase {
  readonly disabled = input(false);
  readonly readonly = input(false);
  readonly required = input(false);
  readonly invalid = input(false);
  readonly name = input('');
  readonly touch = output<void>();
  protected readonly control = viewChild.required<ElementRef<HTMLElement>>('control');

  focus(options?: FocusOptions): void {
    this.control().nativeElement.focus(options);
  }
}
