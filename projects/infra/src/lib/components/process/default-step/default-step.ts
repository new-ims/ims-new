import { Component, computed, inject } from '@angular/core';
import { ProcessStore } from '../../../stores';

@Component({
  selector: 'lib-default-step',
  imports: [],
  templateUrl: './default-step.html',
  styleUrl: './default-step.scss',
})
export class DefaultStep {
  readonly store = inject(ProcessStore);
  readonly steps = this.store.stepsVm;
  readonly debugComments = computed(() => Object
    .entries(this.store.stepsVm().debugComments)
    .map(([key, value]) => ({ key, value }))
  );
}
