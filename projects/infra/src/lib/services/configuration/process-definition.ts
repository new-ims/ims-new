import type { Signal } from '@angular/core';
import type { Model } from '@common/models';
import type { MaybePromise } from '@common/utils';

export type LookupConfig<P extends Model.BaseProcess = Model.BaseProcess, T = unknown> = {
  readonly default: NoInfer<T>;
  readonly getter: (process: P) => MaybePromise<T>;
};

export type LookupRegistry<
  P extends Model.BaseProcess = Model.BaseProcess,
  X extends Record<string, unknown> = Record<string, unknown>,
> = {
  readonly [K in keyof X]: LookupConfig<P, X[K]>;
};

type AnyLookupConfig = LookupConfig<never>;

/** What a definition may declare as `lookups`; the exact type is inferred from the declaration. */
export type LookupDefinitions<P extends Model.BaseProcess> = Readonly<
  Record<string, LookupConfig<P>>
>;

type LookupValue<Lookup> = Lookup extends AnyLookupConfig
  ? Awaited<ReturnType<Lookup['getter']>>
  : never;

type LookupDefault<Lookup> = {
  readonly default: LookupValue<Lookup>;
};

/** Requires the default of each lookup to have the type that its getter returns. */
export type LookupDefaults<Lookups> = {
  readonly [K in keyof Lookups]: LookupDefault<Lookups[K]>;
};

export type AfterEnterLookup<Keys extends string = string> = {
  readonly key: Keys;
  readonly timing: 'afterEnter';
};

export type RequiredLookup<Keys extends string = string> = Keys | AfterEnterLookup<Keys>;

export type RequiredLookups<Keys extends string = string> = readonly RequiredLookup<Keys>[];

// Exists only in the type system: it carries the types of a definition to the step components.
declare const DEFINITION: unique symbol;

type DefinitionTypes<Processes, Lookup, Steps> = {
  readonly processes: Processes;
  readonly lookups: Lookup;
  readonly steps: Steps;
};

// Keyed by process type rather than expressed as a callback, so that comparing definitions does not
// depend on function parameter variance.
type ProcessesByType<P extends Model.BaseProcess> = {
  readonly [K in Model.ProcessType<P>]: Model.ProcessOf<P, K>;
};

/**
 * The types that step components need from a definition: its process types, its lookup declarations,
 * and the `requiredLookups` of each step.
 */
export type TypedDefinition<P extends Model.BaseProcess, Lookup, Steps> = {
  readonly [DEFINITION]: DefinitionTypes<ProcessesByType<P>, Lookup, Steps>;
};

export type AnyProcessDefinition = {
  readonly [DEFINITION]: DefinitionTypes<object, object, object>;
};

/** The definition behind each config builder in a process registry, keyed by process type. */
export type DefinitionsIn<REGISTRY> = {
  readonly [K in keyof REGISTRY]: REGISTRY[K] extends () => Promise<infer Builder> ? Builder : never;
};

type RegisteredProcesses<DEFS> = {
  readonly [K in keyof DEFS]: DEFS[K] extends AnyProcessDefinition
    ? DEFS[K][typeof DEFINITION]['processes'][K & keyof DEFS[K][typeof DEFINITION]['processes']]
    : never;
};

/** The union of all processes in a process registry. */
export type ProcessesIn<REGISTRY> = Extract<
  RegisteredProcesses<DefinitionsIn<REGISTRY>>[keyof REGISTRY],
  Model.BaseProcess
>;

/** The definition of process type `Key`; distributes over a union of keys. */
export type DefinitionOf<DEFS, Key extends string> = Key extends keyof DEFS
  ? Extract<DEFS[Key], AnyProcessDefinition>
  : never;

/** The step names that are declared for every process in `P`. */
export type StepNameOf<DEFS, P extends Model.BaseProcess> = Extract<
  keyof DefinitionOf<DEFS, Model.ProcessType<P>>[typeof DEFINITION]['steps'],
  string
>;

/** The value type of every lookup in a definition, inferred from the getters. */
export type LookupValuesOf<D extends AnyProcessDefinition> = {
  [K in Extract<keyof D[typeof DEFINITION]['lookups'], string>]: LookupValue<
    D[typeof DEFINITION]['lookups'][K]
  >;
};

type KeyOfRequirement<Requirement> = Requirement extends string
  ? Requirement
  : Requirement extends AfterEnterLookup<infer Key>
    ? Key
    : never;

type KeysOfRequirements<Requirements> = Requirements extends readonly (infer Requirement)[]
  ? KeyOfRequirement<Requirement>
  : never;

/** The lookup keys that step `S` of a definition requires, regardless of their timing. */
export type RequiredLookupKeyOf<
  D extends AnyProcessDefinition,
  S extends string,
> = S extends keyof D[typeof DEFINITION]['steps']
  ? KeysOfRequirements<D[typeof DEFINITION]['steps'][S]>
  : never;

export type LookupSignals<Values, Keys extends PropertyKey = keyof Values> = {
  readonly [K in Extract<keyof Values, Keys>]: Signal<Values[K]>;
};

/** A union with one lookup-signals object per process in `P`, holding what step `S` requires. */
export type StepLookups<DEFS, P extends Model.BaseProcess, S extends string> = P extends unknown
  ? LookupSignals<
      LookupValuesOf<DefinitionOf<DEFS, Model.ProcessType<P>>>,
      RequiredLookupKeyOf<DefinitionOf<DEFS, Model.ProcessType<P>>, S>
    >
  : never;

/** A union with one lookup-signals object per process in `P`, holding every defined lookup. */
export type ProcessLookups<DEFS, P extends Model.BaseProcess> = P extends unknown
  ? LookupSignals<LookupValuesOf<DefinitionOf<DEFS, Model.ProcessType<P>>>>
  : never;

// Compares by type identity. Mutual assignability would let `any` match every type.
type IsSame<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

type AllSame<Lookups, Key extends PropertyKey, Other = Lookups> = Lookups extends unknown
  ? Other extends unknown
    ? IsSame<Lookups[Key & keyof Lookups], Other[Key & keyof Other]>
    : never
  : never;

type ConflictingKey<Lookups, CommonKeys extends PropertyKey = keyof Lookups> = {
  [K in CommonKeys]: [AllSame<Lookups, K>] extends [true] ? never : K;
}[CommonKeys];

/** Lookups that every process in `P` requires in step `S`, but with different value types. */
export type ConflictingLookupOf<DEFS, P extends Model.BaseProcess, S extends string> = Extract<
  ConflictingKey<StepLookups<DEFS, P, S>>,
  string
>;

/** Whether `T` is exactly one type, rather than a union or `never`. */
export type IsSingle<T, All = T> = [T] extends [never]
  ? false
  : T extends unknown
    ? [All] extends [T]
      ? true
      : false
    : never;
