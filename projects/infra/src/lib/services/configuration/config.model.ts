import { Model } from '@common/models';
import { InjectionToken, Type } from '@angular/core';
import { MaybePromise, Override } from '@common/utils';
import { Adapter } from '@common/adapter';
import type { AnyStepComponent, StepComponent } from '../../steps/step-context';
import type {
  DefinitionOf,
  IsSingle,
  LookupDefaults,
  LookupDefinitions,
  LookupRegistry,
  LookupValuesOf,
  RequiredLookupKeyOf,
  RequiredLookups,
  StepNameOf,
  TypedDefinition,
} from './process-definition';

//#region Callback Types
// `P` is the process type a config applies to: a single process or a union of processes.
export type ProcessFunction<P extends Model.BaseProcess, Result = void> = (process: P) => Result;

export type ProcessMaybeAsyncFunction<P extends Model.BaseProcess, Result = void> = ProcessFunction<
  P,
  MaybePromise<Result>
>;

export type ProcessConverter<P extends Model.BaseProcess> = ProcessMaybeAsyncFunction<P, P>;

export type OnEnterResult<P extends Model.BaseProcess> = P;

export type OnEnterHook<P extends Model.BaseProcess = Model.BaseProcess> =
  ProcessMaybeAsyncFunction<P, OnEnterResult<P>>;

/** An enter hook shared by a group of processes. It must return the same process type it receives. */
export type GroupOnEnterHook<GROUP extends Model.BaseProcess> = <P extends GROUP>(
  process: P,
) => MaybePromise<OnEnterResult<P>>;

export const CONTINUE_ACTIONS = [
  'NEXT',
  'HOME',
  'NEXT&HOME',
  'PREVIOUS&HOME',
  'STAY',
  'LETTERS',
] as const;
export type ContinueAction = (typeof CONTINUE_ACTIONS)[number];

export type OnCompleteResult = {
  continue: ContinueAction;
  nextStepName?: string;
  completionMessage?: string;
};

export type OnCompleteHook<P extends Model.BaseProcess = Model.BaseProcess> =
  ProcessMaybeAsyncFunction<P, OnCompleteResult>;

export type CommentedPredicateResult = [boolean, string];
export type ProcessPredicate<P extends Model.BaseProcess = Model.BaseProcess> = (
  process: P,
  login: Adapter.UserInfo,
) => CommentedPredicateResult;

//#endregion Callback Types

//#region Info Tabs
export interface ProcessInfo<P extends Model.BaseProcess = Model.BaseProcess> {
  readonly id: string;
  readonly label: string;
  readonly component?: Type<any>;
  readonly overrideIsEnabled?: ProcessPredicate<P>;
  readonly overrideIsVisible?: ProcessPredicate<P>;
}
//#endregion Info Tabs

/** A configured step whose process type and component are not known statically. */
export type ProcessStep<
  P extends Model.BaseProcess = Model.BaseProcess,
  LookupKeys extends string = string,
> = {
  readonly name: string;
  readonly label: string;
  readonly alwaysEnabled?: boolean;
  readonly component?: Type<AnyStepComponent>;
  readonly overrideIsEnabled?: ProcessPredicate<P>;
  readonly overrideReadonly?: ProcessPredicate<P>;
  readonly onEnter?: OnEnterHook<P>;
  readonly onComplete?: OnCompleteHook<P>;
  readonly requiredLookups?: RequiredLookups<LookupKeys>;
};

export interface ProcessConfig<
  P extends Model.BaseProcess = Model.BaseProcess,
  Lookup extends Record<string, unknown> = Record<string, unknown>,
> {
  readonly processType: Model.ProcessType<P>;
  readonly processName: string;
  readonly steps: ProcessStep<P, Extract<keyof Lookup, string>>[];
  readonly infos: ProcessInfo<P>[];
  readonly verifyInsured: boolean;
  readonly overrideIsEnabled?: ProcessPredicate<P>;
  readonly overrideReadonly?: ProcessPredicate<P>;
  readonly onEnter?: OnEnterHook<P>;
  readonly lookups?: LookupRegistry<P, Lookup>;
}

//#region Definitions
// A definition shared by several process types must be valid for each of them separately.
type DefinitionHook<P extends Model.BaseProcess> =
  IsSingle<P> extends true ? OnEnterHook<P> : GroupOnEnterHook<P>;

// `Required` is inferred from `requiredLookups`. The keys are declared as `never` because excess
// properties are not reported in the result of a factory.
type StepDefinitionMembers<P extends Model.BaseProcess, LookupKeys extends string, Required> = {
  readonly requiredLookups?: Required & RequiredLookups<LookupKeys>;
  readonly onEnter?: DefinitionHook<P>;
  readonly name?: never;
  /** Attach components with `withComponents`; here they would make their own type circular. */
  readonly component?: never;
};

/** A step without its name, which is its key, and without its component. */
export type StepDefinition<
  P extends Model.BaseProcess,
  LookupKeys extends string = string,
  Required = unknown,
> = Override<ProcessStep<P>, StepDefinitionMembers<P, LookupKeys, Required>>;

type ProcessDefinitionMembers<
  P extends Model.BaseProcess,
  Lookup extends LookupDefinitions<P>,
  Steps,
> = {
  readonly lookups: Lookup & LookupDefaults<Lookup>;
  /** The step tabs. Their order here is the order of the tabs. */
  readonly steps: {
    readonly [S in keyof Steps]: StepDefinition<P, Extract<keyof Lookup, string>, Steps[S]>;
  };
  readonly onEnter?: DefinitionHook<P>;
  readonly processType?: never;
};

/** Everything in a process config except the components of its steps. */
export type ProcessDefinitionBody<
  P extends Model.BaseProcess,
  Lookup extends LookupDefinitions<P>,
  Steps,
> = Override<ProcessConfig<P>, ProcessDefinitionMembers<P, Lookup, Steps>>;

type SharedDefinition<P extends Model.BaseProcess, Lookup, Steps> = {
  readonly [K in Model.ProcessType<P>]: TypedDefinition<P, Lookup, Steps>;
};

/** The component of each step. Each must implement that step for every process in `P`. */
export type StepComponents<P extends Model.BaseProcess, Lookup, Steps> = {
  readonly [S in Extract<keyof Steps, string>]?: Type<
    StepComponent<SharedDefinition<P, Lookup, Steps>, P, S>
  >;
};

type BuildConfig<P extends Model.BaseProcess, Lookup, Steps> = <Key extends Model.ProcessType<P>>(
  processType: Key,
) => DefinedProcessConfig<SharedDefinition<P, Lookup, Steps>, Model.ProcessOf<P, Key>>;

/**
 * Builds the config of one of the process types that a definition describes. It carries the types of
 * the definition, so that a process registry is enough to find them.
 */
export type ProcessConfigBuilder<P extends Model.BaseProcess, Lookup, Steps> = BuildConfig<
  P,
  Lookup,
  Steps
> &
  TypedDefinition<P, Lookup, Steps>;

type ComponentRegistration<P extends Model.BaseProcess, Lookup, Steps> = {
  /** Completes the definition with the components of its steps. */
  withComponents(
    components: StepComponents<P, Lookup, Steps>,
  ): ProcessConfigBuilder<P, Lookup, Steps>;
};

/** Everything about a process except its step components, which derive their types from it. */
export type ProcessDefinition<P extends Model.BaseProcess, Lookup, Steps> = TypedDefinition<
  P,
  Lookup,
  Steps
> &
  ComponentRegistration<P, Lookup, Steps>;
//#endregion Definitions

//#region Complete configs
type DefinedStepMembers<DEFS, P extends Model.BaseProcess, S extends string> = {
  readonly name: S;
  readonly component?: Type<StepComponent<DEFS, P, S>>;
  readonly requiredLookups?: RequiredLookups<
    RequiredLookupKeyOf<DefinitionOf<DEFS, Model.ProcessType<P>>, S>
  >;
};

type DefinedStep<
  DEFS,
  P extends Model.BaseProcess,
  S extends string = StepNameOf<DEFS, P>,
> = S extends unknown ? Override<ProcessStep<P>, DefinedStepMembers<DEFS, P, S>> : never;

type DefinedMembers<DEFS, P extends Model.BaseProcess> = {
  readonly steps: DefinedStep<DEFS, P>[];
  readonly lookups: LookupRegistry<P, LookupValuesOf<DefinitionOf<DEFS, Model.ProcessType<P>>>>;
};

/** A complete config, typed by its definition. A union of configs for a union of processes. */
export type DefinedProcessConfig<DEFS, P extends Model.BaseProcess> = P extends unknown
  ? Override<
      ProcessConfig<P, LookupValuesOf<DefinitionOf<DEFS, Model.ProcessType<P>>>>,
      DefinedMembers<DEFS, P>
    >
  : never;
//#endregion Complete configs

type ProcessTypeOf<P extends Model.BaseProcess> = {
  readonly processType: Model.ProcessType<P>;
};

type RegisteredBuilder<P extends Model.BaseProcess> = TypedDefinition<P, object, object> &
  ((processType: Model.ProcessType<P>) => ProcessTypeOf<P>);

/** Maps each process type of the mapper to a lazy loader of its config builder. */
export type ConfigRegistry<MAPPER extends Model.ProcessMapper = Model.ProcessMapper> = {
  readonly [K in Model.ProcessTypeKeys<MAPPER>]: () => Promise<
    RegisteredBuilder<Model.ProcessOf<MAPPER, K>>
  >;
};

// The infrastructure itself does not know the application's process types.
type AnyConfigBuilder = (processType: string) => ProcessConfig;

export type AnyConfigRegistry = Readonly<Record<string, () => Promise<AnyConfigBuilder>>>;

export const CONFIG_REGISTRY_TOKEN = new InjectionToken<AnyConfigRegistry>('CONFIG_REGISTRY_TOKEN');
