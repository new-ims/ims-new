import type { Signal } from '@angular/core';
import type { FieldTree } from '@angular/forms/signals';
import type { Model } from '@common/models';
import { describe, expectTypeOf, it } from 'vitest';
import {
  defineProcess,
  DefinedProcessConfig,
  getLookup,
  processes,
  withConfigs,
} from '../../public-api';

// These checks run when the test build type-checks this file. The callbacks passed to `typeCheck`
// are never executed.
const typeCheck = (_: () => void): void => {};

type Choice = { readonly id: number; readonly label: string };
// Structurally identical to `Choice`, but declared separately.
type BetaChoice = { readonly id: number; readonly label: string };
type Extra = { readonly extra: boolean };

interface AlphaProcess extends Model.BaseProcess<'alpha'> {
  readonly alphaOnly: string;
}
interface BetaProcess extends Model.BaseProcess<'beta'> {
  readonly betaOnly: number;
}
interface GammaProcess extends Model.BaseProcess<'gamma'> {
  readonly gammaOnly: boolean;
}
type Mapper = AlphaProcess | BetaProcess | GammaProcess;
type Shared = AlphaProcess | BetaProcess;

const common = { processName: '', verifyInsured: false, infos: [] };

const alpha = defineProcess<AlphaProcess>()(() => ({
  ...common,
  lookups: {
    choices: { default: [], getter: async (): Promise<Choice[]> => [] },
    alphaValue: { default: '', getter: (process) => process.alphaOnly },
    conflicting: { default: '', getter: () => 'text' },
    loose: { default: '', getter: (): any => 'text' },
  },
  steps: {
    COMMON: {
      label: '',
      requiredLookups: ['choices', { key: 'alphaValue', timing: 'afterEnter' }],
      // Uses a type that is derived from this definition.
      onEnter: async (process) => {
        app.injectLookups<AlphaProcess>().alphaValue();
        return process;
      },
    },
    CONFLICT: { label: '', requiredLookups: ['choices', 'conflicting'] },
    LOOSE: { label: '', requiredLookups: ['loose'] },
    ALPHA: { label: '', requiredLookups: ['alphaValue'] },
    EMPTY: { label: '' },
  },
}));

const beta = defineProcess<BetaProcess>()(() => ({
  ...common,
  lookups: {
    choices: { default: [], getter: async (): Promise<BetaChoice[]> => [] },
    betaValue: { default: 0, getter: async (process) => process.betaOnly },
    conflicting: { default: 0, getter: () => 1 },
    loose: { default: '', getter: () => 'text' },
  },
  steps: {
    COMMON: { label: '', requiredLookups: ['choices', 'betaValue'] },
    CONFLICT: { label: '', requiredLookups: ['choices', 'conflicting'] },
    LOOSE: { label: '', requiredLookups: ['loose'] },
  },
}));

const gamma = defineProcess<GammaProcess>()(() => ({ ...common, lookups: {}, steps: {} }));

type Definitions = {
  readonly alpha: typeof alpha;
  readonly beta: typeof beta;
  readonly gamma: typeof gamma;
};

const app = processes<Mapper, Definitions>();

class SharedStep extends app.processStep<Shared, 'COMMON'>() {
  readonly process = this.injectActiveProcess();
  readonly store = this.injectActiveProcessStore();
  readonly config = this.injectActiveConfig();
  readonly processType = this.injectProcessType();
  readonly lookups = this.injectActiveLookups();
  readonly context = this.injectActiveContext();
  readonly form = this.imsForm();
}
class AlphaStep extends app.processStep<AlphaProcess, 'ALPHA'>() {}
class AlphaCommonStep extends app.processStep<AlphaProcess, 'COMMON'>() {}
class PlainComponent {}

describe('typed process steps', () => {
  it('derives the member types from the process types and step', () => {
    expectTypeOf<SharedStep['process']>().toEqualTypeOf<Signal<Shared>>();
    expectTypeOf<SharedStep['processType']>().toEqualTypeOf<'alpha' | 'beta'>();
    expectTypeOf<SharedStep['form']>().toEqualTypeOf<FieldTree<Shared>>();
    expectTypeOf<SharedStep['config']>().toEqualTypeOf<
      DefinedProcessConfig<Definitions, AlphaProcess> | DefinedProcessConfig<Definitions, BetaProcess>
    >();
    expectTypeOf<Parameters<SharedStep['store']['updateProcess']>[0]>().toEqualTypeOf<Shared>();
    expectTypeOf<Parameters<SharedStep['store']['selectStep']>[0]>().toEqualTypeOf<
      'COMMON' | 'CONFLICT' | 'LOOSE'
    >();
  });

  it('exposes common lookups directly and the others after an `in` check', () => {
    typeCheck(() => {
      const { lookups } = null as unknown as SharedStep;
      expectTypeOf(lookups.choices()).toEqualTypeOf<Choice[]>();
      // @ts-expect-error required by alpha only
      lookups.alphaValue;
      // @ts-expect-error defined, but not required by this step
      lookups.conflicting;
      if ('alphaValue' in lookups) {
        expectTypeOf(lookups.alphaValue()).toEqualTypeOf<string>();
      } else {
        expectTypeOf(lookups.betaValue()).toEqualTypeOf<number>();
      }
    });
  });

  it('gives a step without required lookups none', () => {
    class EmptyStep extends app.processStep<AlphaProcess, 'EMPTY'>() {
      readonly lookups = this.injectActiveLookups();
    }
    expectTypeOf<keyof EmptyStep['lookups']>().toEqualTypeOf<never>();
  });

  it('narrows the whole context by process type', () => {
    typeCheck(() => {
      const { context } = null as unknown as SharedStep;
      if (context.processType === 'alpha') {
        expectTypeOf(context.process).toEqualTypeOf<Signal<AlphaProcess>>();
        expectTypeOf(context.lookups.alphaValue()).toEqualTypeOf<string>();
        expectTypeOf(context.config).toEqualTypeOf<DefinedProcessConfig<Definitions, AlphaProcess>>();
        expectTypeOf(context.store.updateProcess).parameter(0).toEqualTypeOf<AlphaProcess>();
        expectTypeOf(context.store.selectStep).parameter(0).toEqualTypeOf<
          'COMMON' | 'CONFLICT' | 'LOOSE' | 'ALPHA' | 'EMPTY'
        >();
        // @ts-expect-error belongs to beta
        context.lookups.betaValue;
      }
    });
  });

  it('rejects invalid step declarations', () => {
    typeCheck(() => {
      // @ts-expect-error ALPHA is not a step of beta
      app.processStep<Shared, 'ALPHA'>();
      // @ts-expect-error `conflicting` is a string in alpha and a number in beta
      app.processStep<Shared, 'CONFLICT'>();
      // @ts-expect-error `any` is not the same type as string
      app.processStep<Shared, 'LOOSE'>();
      // @ts-expect-error more than one step name
      app.processStep<AlphaProcess, 'COMMON' | 'ALPHA'>();
      // @ts-expect-error not the process type the application uses
      app.processStep<AlphaProcess & Extra, 'COMMON'>();
      // Without beta there is nothing to conflict with.
      app.processStep<AlphaProcess, 'CONFLICT'>();
    });
  });

  it('rejects invalid definitions', () => {
    typeCheck(() => {
      const lookups = { known: { default: 0, getter: () => 1 } };
      defineProcess<AlphaProcess>()(() => ({
        ...common,
        lookups,
        // @ts-expect-error unknown lookup
        steps: { STEP: { label: '', requiredLookups: ['unknown'] } },
      }));
      defineProcess<AlphaProcess>()(() => ({
        ...common,
        lookups: {},
        // @ts-expect-error unknown lookup, in a process without lookups
        steps: { STEP: { label: '', requiredLookups: ['unknown'] } },
      }));
      defineProcess<AlphaProcess>()(() => ({
        ...common,
        // @ts-expect-error the default does not match the getter
        lookups: { known: { default: 'text', getter: () => 1 } },
        steps: {},
      }));
      defineProcess<AlphaProcess>()(() => ({
        ...common,
        lookups,
        // @ts-expect-error components are attached with `withComponents`
        steps: { STEP: { label: '', component: PlainComponent } },
      }));
      // @ts-expect-error alpha's definition cannot describe beta
      processes<Mapper, Record<'alpha' | 'beta' | 'gamma', typeof alpha>>();
    });
  });

  it('checks components against the process and step', () => {
    typeCheck(() => {
      const build = alpha.withComponents({ COMMON: SharedStep, ALPHA: AlphaStep });
      const config = build('alpha');
      expectTypeOf(config.processType).toEqualTypeOf<'alpha'>();
      expectTypeOf(config).toExtend<DefinedProcessConfig<Definitions, AlphaProcess>>();
      // @ts-expect-error the definition does not describe beta
      build('beta');
      // @ts-expect-error the component implements another step
      alpha.withComponents({ ALPHA: SharedStep });
      // @ts-expect-error the component is not a step component
      alpha.withComponents({ ALPHA: PlainComponent });
      // @ts-expect-error the component does not support beta
      beta.withComponents({ COMMON: AlphaCommonStep });
      // @ts-expect-error unknown step
      alpha.withComponents({ OTHER: AlphaStep });
    });
  });

  it('checks a shared definition against each of its process types', () => {
    typeCheck(() => {
      const steps = { COMMON: { label: '' } };
      const shared = defineProcess<Shared>()((processType) => ({
        ...common,
        processName: processType,
        lookups: {},
        steps,
        onEnter: async (process) => ({ ...process, insuredVerified: true }),
      }));
      expectTypeOf(shared.withComponents({})('beta').processType).toEqualTypeOf<'beta'>();

      type SharedDefinitions = Record<'alpha' | 'beta', typeof shared>;
      const sharedApp = processes<Shared, SharedDefinitions>();
      class Both extends sharedApp.processStep<Shared, 'COMMON'>() {}
      class OnlyAlpha extends sharedApp.processStep<AlphaProcess, 'COMMON'>() {}
      shared.withComponents({ COMMON: Both });
      // @ts-expect-error the component does not support beta
      shared.withComponents({ COMMON: OnlyAlpha });

      const onEnter = (process: Shared): Shared => process;
      // @ts-expect-error the hook could replace the process with one of another type
      defineProcess<Shared>()(() => ({ ...common, lookups: {}, steps, onEnter }));
    });
  });

  it('checks lazy loaders against their process type', () => {
    typeCheck(() => {
      const alphaConfig = alpha.withComponents({})('alpha');
      const betaConfig = beta.withComponents({})('beta');
      const gammaConfig = gamma.withComponents({})('gamma');
      withConfigs<Mapper, Definitions>({
        alpha: async () => alphaConfig,
        beta: async () => betaConfig,
        gamma: async () => gammaConfig,
      });
      withConfigs<Mapper, Definitions>({
        // @ts-expect-error beta's config is registered for alpha
        alpha: async () => betaConfig,
        beta: async () => betaConfig,
        gamma: async () => gammaConfig,
      });
      // The config-based helpers still infer from a complete config.
      expectTypeOf(getLookup(alphaConfig, 'choices')).toEqualTypeOf<Signal<Choice[]>>();
    });
  });
});
