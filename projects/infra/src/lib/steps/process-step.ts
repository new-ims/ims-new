import { inject, untracked } from '@angular/core';
import type { SchemaOrSchemaFn } from '@angular/forms/signals';
import type { Model } from '@common/models';
import { imsForm } from '../forms/ims-form';
import type { ProcessConfig, ProcessStep } from '../services/configuration/config.model';
import type {
  ConflictingLookupOf,
  IsSingle,
  ProcessDefinitions,
  StepNameOf,
} from '../services/configuration/process-definition';
import { getRequiredLookupKeyGroups } from '../services/lookups/get-lookup';
import { injectLookupSignals } from '../services/lookups/lookup-signals';
import { ConfigStore } from '../stores/config/config.store';
import { ProcessStore } from '../stores/process/process.store';
import type { ProcessStepInstance } from './step-context';

type ActiveStepContext = {
  readonly config: ProcessConfig;
  readonly store: InstanceType<typeof ProcessStore>;
};

function injectActive(): ActiveStepContext {
  const store = inject(ProcessStore);
  const config = untracked(inject(ConfigStore).config);
  if (!config) {
    throw new Error('A process step requires an active config, but none was set.');
  }
  if (!untracked(store.process)) {
    throw new Error('A process step requires an active process, but none was loaded.');
  }
  return { config, store };
}

// `selectStep` does not update the selected tab when returning to the process's current step, so
// the step a component is registered for takes precedence over the selected one.
function findActiveStep({ config, store }: ActiveStepContext, component: unknown): ProcessStep | null {
  return (
    config.steps.find((step) => step.component === component) ??
    untracked(store.stepsVm).selectedStep?.model ??
    null
  );
}

// The untyped implementation behind every `processStep<P, S>()`.
class ProcessStepBase {
  injectActiveProcess() {
    return injectActive().store.process;
  }

  injectActiveProcessStore() {
    return injectActive().store;
  }

  injectActiveConfig() {
    return injectActive().config;
  }

  injectProcessType() {
    return injectActive().config.processType;
  }

  injectActiveLookups() {
    const active = injectActive();
    const step = findActiveStep(active, this.constructor);
    const { before, afterEnter } = getRequiredLookupKeyGroups(step?.requiredLookups ?? []);
    return injectLookupSignals(active.config, [...before, ...afterEnter]);
  }

  injectActiveContext() {
    return {
      processType: this.injectProcessType(),
      process: this.injectActiveProcess(),
      store: this.injectActiveProcessStore(),
      config: this.injectActiveConfig(),
      lookups: this.injectActiveLookups(),
    };
  }

  imsForm(schema?: SchemaOrSchemaFn<Model.BaseProcess>) {
    injectActive();
    return imsForm(schema);
  }
}

// Resolves to no arguments for a valid step. Otherwise the call fails with the message as the
// missing argument.
type StepErrors<
  MAPPER extends Model.ProcessMapper,
  DEFS,
  P extends Model.BaseProcess,
  S extends string,
> = [Model.ProcessOf<MAPPER, Model.ProcessType<P>>] extends [P]
  ? IsSingle<S> extends true
    ? [ConflictingLookupOf<DEFS, P, S>] extends [never]
      ? []
      : [error: `Lookup '${ConflictingLookupOf<DEFS, P, S>}' has a different type in each process`]
    : [error: 'A step component must declare exactly one step name']
  : [error: 'The process type must be a member of the application process mapper'];

/** Creates the base class of a component that implements step `S` for every process in `P`. */
export type ProcessStepFactory<
  MAPPER extends Model.ProcessMapper,
  DEFS extends ProcessDefinitions<MAPPER>,
> = <P extends MAPPER, S extends StepNameOf<DEFS, P>>(
  ...errors: StepErrors<MAPPER, DEFS, P, S>
) => abstract new () => ProcessStepInstance<DEFS, P, S>;

/** Binds the step factory to an application's definitions. Exposed as `processes().processStep`. */
export function createProcessStep<
  MAPPER extends Model.ProcessMapper,
  DEFS extends ProcessDefinitions<MAPPER>,
>(): ProcessStepFactory<MAPPER, DEFS> {
  // `P` and `S` are erased here. Config registration is what guarantees that a component is only
  // rendered for a process and a step that it declares.
  return (() => ProcessStepBase) as unknown as ProcessStepFactory<MAPPER, DEFS>;
}
