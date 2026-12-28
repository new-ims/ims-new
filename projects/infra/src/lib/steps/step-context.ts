import type { Signal } from '@angular/core';
import type { FieldTree, SchemaOrSchemaFn } from '@angular/forms/signals';
import type { Model } from '@common/models';
import type { Override } from '@common/utils';
import type { DefinedProcessConfig } from '../services/configuration/config.model';
import type {
  DefinitionOf,
  RequiredLookupKeyOf,
  StepLookups,
  StepNameOf,
} from '../services/configuration/process-definition';
import type { KnownProcessStore } from '../stores/process/process.store';

// Exists only in the type system, so that nothing but the step factory can produce the contract.
declare const STEP_CONTRACT: unique symbol;

type StepSupport<DEFS, P extends Model.BaseProcess, S extends string> = {
  readonly process: P;
  readonly requiredLookups: RequiredLookupKeyOf<DefinitionOf<DEFS, Model.ProcessType<P>>, S>;
  readonly lookups: StepLookups<DEFS, P, S>;
};

// Keyed by process type rather than expressed as a callback, so that checking a component against
// a config does not depend on function parameter variance.
type SupportedProcesses<DEFS, P extends Model.BaseProcess, S extends string> = {
  readonly [K in Model.ProcessType<P>]: StepSupport<DEFS, Model.ProcessOf<P, K>, S>;
};

type StepContract<S extends string, Processes extends object> = {
  readonly step: S;
  readonly processes: Processes;
};

/** An instance of a component that implements step `S` for (at least) every process in `P`. */
export type StepComponent<DEFS, P extends Model.BaseProcess, S extends string> = {
  readonly [STEP_CONTRACT]: StepContract<S, SupportedProcesses<DEFS, P, S>>;
};

/** A step component whose process types and step are not known statically. */
export type AnyStepComponent = {
  readonly [STEP_CONTRACT]: StepContract<string, object>;
};

/** The process store, typed for `P` and restricted to the step names declared for `P`. */
export type StepProcessStore<DEFS, P extends Model.BaseProcess> = Override<
  KnownProcessStore<P>,
  StepSelection<StepNameOf<DEFS, P>>
>;

type StepSelection<Names extends string> = {
  selectStep: (nextStep: Names) => Promise<void>;
  setCurrentStep: (stepName: Names) => void;
};

/** Pairs each process type in `P` with its own process signal, store, config and lookups. */
export type StepContext<DEFS, P extends Model.BaseProcess, S extends string> = P extends unknown
  ? StepContextOf<DEFS, P, S>
  : never;

type StepContextOf<DEFS, P extends Model.BaseProcess, S extends string> = {
  readonly processType: Model.ProcessType<P>;
  readonly process: Signal<P>;
  readonly store: StepProcessStore<DEFS, P>;
  readonly config: DefinedProcessConfig<DEFS, P>;
  readonly lookups: StepLookups<DEFS, P, S>;
};

/**
 * The members a step component inherits from `processStep<P, S>()`. All of them require an
 * injection context, so call them in field initializers or in the constructor.
 */
export interface ProcessStepInstance<DEFS, P extends Model.BaseProcess, S extends string>
  extends StepComponent<DEFS, P, S> {
  /** The active process. Reflects every store update. */
  injectActiveProcess(): Signal<P>;
  injectActiveProcessStore(): StepProcessStore<DEFS, P>;
  /** The config object the application was started with. */
  injectActiveConfig(): DefinedProcessConfig<DEFS, P>;
  /** The active process type, which never changes during the lifetime of the application. */
  injectProcessType(): Model.ProcessType<P>;
  /**
   * A signal for every lookup the step requires. Accessing a property requests that lookup;
   * creating the object or listing its keys does not.
   */
  injectActiveLookups(): StepLookups<DEFS, P, S>;
  /** All of the above in one object that can be narrowed by `processType`. */
  injectActiveContext(): StepContext<DEFS, P, S>;
  /** A form over the active process, synchronized with the store. */
  imsForm(schema?: SchemaOrSchemaFn<P>): FieldTree<P>;
}
