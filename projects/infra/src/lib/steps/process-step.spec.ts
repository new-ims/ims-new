import { ApplicationInitStatus, Component, getDebugNode, inject, InjectionToken, Injectable, Service } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormField } from '@angular/forms/signals';
import type { Adapter } from '@common/adapter';
import type { Model } from '@common/models';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ConfigStore,
  defineProcess,
  FIELD_OPTIONS,
  InfraAdapterBase,
  processes,
  ProcessStore,
  provideInfra,
  Shell,
  withAdapter,
  withConfigs,
  withOptions,
} from '../../public-api';

type Option = { readonly value: string; readonly label: string };
type City = Option & { readonly country: string };

interface TripProcess<T extends string> extends Model.BaseProcess<T> {
  readonly country: string;
  readonly city: string;
}
type AlphaProcess = TripProcess<'alpha'>;
type BetaProcess = TripProcess<'beta'>;
type Mapper = AlphaProcess | BetaProcess;

/** Lets a test decide when each lookup resolves, and records what was called in which order. */
@Service()
class Backend {
  readonly calls: string[] = [];
  readonly #blocked = new Map<string, Promise<void>>();

  block(name: string): () => void {
    let release = () => {};
    this.#blocked.set(name, new Promise((resolve) => (release = resolve)));
    return release;
  }

  async load<T>(name: string, value: T): Promise<T> {
    this.calls.push(name);
    await this.#blocked.get(name);
    return value;
  }
}

const load = <T>(name: string, value: T): Promise<T> => inject(Backend).load(name, value);
const option = (value: string): Option => ({ value, label: value });
const city = (country: string, value: string): City => ({ ...option(value), country });

const common = {
  processName: 'Trip',
  verifyInsured: false,
  infos: [],
  overrideIsEnabled: (): [boolean, string] => [true, ''],
};

const alphaDefinition = defineProcess<AlphaProcess>()(() => ({
  ...common,
  lookups: {
    countries: { default: [], getter: () => load('countries', [option('FR'), option('IT')]) },
    cities: {
      default: [],
      getter: () => load('cities', [city('FR', 'Paris'), city('IT', 'Rome'), city('IT', 'Milan')]),
    },
    alphaNote: { default: '', getter: (process) => load('alphaNote', `note of ${process.processKey}`) },
    late: { default: 0, getter: () => load('late', 7) },
    unused: { default: 0, getter: () => load('unused', 1) },
  },
  steps: {
    TRIP: {
      label: 'Trip',
      requiredLookups: ['countries', 'cities', 'alphaNote', { key: 'late', timing: 'afterEnter' }],
      onEnter: async (process) => {
        const { calls } = inject(Backend);
        calls.push(`onEnter with ${app.injectLookups<AlphaProcess>().countries().length} countries`);
        return process;
      },
    },
    SUMMARY: { label: 'Summary', requiredLookups: ['countries'] },
    NOTES: { label: 'Notes' },
  },
}));

const betaDefinition = defineProcess<BetaProcess>()(() => ({
  ...common,
  lookups: {
    countries: { default: [], getter: () => load('countries', [option('JP')]) },
    cities: { default: [], getter: () => load('cities', [city('JP', 'Tokyo')]) },
    betaLimit: { default: 0, getter: () => load('betaLimit', 42) },
  },
  steps: {
    TRIP: { label: 'Trip', requiredLookups: ['countries', 'cities', 'betaLimit'] },
    SUMMARY: { label: 'Summary' },
  },
}));

type Definitions = {
  readonly alpha: typeof alphaDefinition;
  readonly beta: typeof betaDefinition;
};
const app = processes<Mapper, Definitions>();

@Component({
  selector: 'test-trip',
  imports: [FormField],
  template: `
    <input [formField]="form.country" />
    @for (item of lookups.countries(); track item.value) {
      <li>{{ item.label }}</li>
    }
  `,
})
class TripStep extends app.processStep<Mapper, 'TRIP'>() {
  readonly process = this.injectActiveProcess();
  readonly store = this.injectActiveProcessStore();
  readonly config = this.injectActiveConfig();
  readonly processType = this.injectProcessType();
  readonly lookups = this.injectActiveLookups();
  readonly context = this.injectActiveContext();
  readonly form = this.imsForm((path) => {
    withOptions(path.country, this.lookups.countries);
    withOptions(path.city, (ctx) =>
      this.lookups.cities().filter((item) => item.country === ctx.valueOf(path.country)),
    );
  });
  readonly cityOptions = () =>
    this.form.city().metadata(FIELD_OPTIONS)?.()?.options.map((item) => item.value);
}

@Component({ selector: 'test-summary', template: `summary` })
class SummaryStep extends app.processStep<Mapper, 'SUMMARY'>() {
  readonly lookups = this.injectActiveLookups();
}

const alphaConfig = alphaDefinition.withComponents({ TRIP: TripStep, SUMMARY: SummaryStep })('alpha');
const betaConfig = betaDefinition.withComponents({ TRIP: TripStep, SUMMARY: SummaryStep })('beta');

const PROCESS = new InjectionToken<Mapper>('PROCESS');

@Injectable()
class TestAdapter implements InfraAdapterBase<Mapper> {
  readonly #process = inject(PROCESS);

  async login(): Promise<Adapter.LoginOutput<Mapper>> {
    return {
      processKey: this.#process.processKey,
      processType: this.#process.processType,
      processDisabled: false,
      isHistorical: false,
      userInfo: { displayName: '', isDoctor: false, userId: '', loginResultCode: 0 },
    };
  }

  async getProcess(): Promise<Adapter.GetProcessOutput<Mapper>> {
    return { process: this.#process };
  }
}

function createProcess(processType: Mapper['processType'], stepName = 'TRIP'): Mapper {
  return {
    processType,
    processKey: `${processType}-1`,
    stepName,
    selectedTab: '',
    step: 1,
    taskName: 'CLERK',
    insuredVerified: true,
    module: 'TOOLS',
    company: 'MIGDAL',
    insured: { identity: 1 },
    country: processType === 'alpha' ? 'FR' : 'JP',
    city: '',
  } as Mapper;
}

function configure(process: Mapper): Backend {
  TestBed.configureTestingModule({
    providers: [
      { provide: PROCESS, useValue: process },
      provideInfra(
        withAdapter(TestAdapter),
        withConfigs<Mapper, Definitions>({ alpha: async () => alphaConfig, beta: async () => betaConfig }),
      ),
    ],
  });
  return TestBed.inject(Backend);
}

async function renderShell(): Promise<ComponentFixture<Shell>> {
  await vi.waitFor(() => expect(TestBed.inject(ProcessStore).process()).not.toBeNull());
  const fixture = TestBed.createComponent(Shell);
  await vi.waitFor(() => expect(fixture.nativeElement.querySelector('test-trip, test-summary')).not.toBeNull());
  return fixture;
}

function instanceOf<T>(fixture: ComponentFixture<Shell>, selector: string): T {
  return getDebugNode(fixture.nativeElement.querySelector(selector))?.componentInstance as T;
}

function clickTab(fixture: ComponentFixture<Shell>, label: string): void {
  const tabs: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('[role=tab]'));
  const tab = tabs.find((item) => item.textContent?.trim() === label);
  tab?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  tab?.click();
}

describe('defineProcess', () => {
  it('builds a config per process type with the steps in order and their components', () => {
    const definition = defineProcess<Mapper>()((processType) => ({
      ...common,
      processName: `${processType} trip`,
      lookups: { days: { default: 0, getter: () => 1 } },
      steps: { SUMMARY: { label: 'S' }, TRIP: { label: 'T', requiredLookups: ['days'] } },
    }));
    const build = definition.withComponents({});

    expect(build('beta')).toMatchObject({ processType: 'beta', processName: 'beta trip' });
    expect(build('alpha').steps).toEqual([
      { name: 'SUMMARY', label: 'S', component: undefined },
      { name: 'TRIP', label: 'T', component: undefined, requiredLookups: ['days'] },
    ]);
    expect(alphaConfig.steps.map((step) => step.component)).toEqual([TripStep, SummaryStep, undefined]);
  });
});

describe('processStep', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  it.each([
    {
      processType: 'alpha' as const,
      config: alphaConfig,
      countries: ['FR', 'IT'],
      own: { alphaNote: 'note of alpha-1', late: 7 },
    },
    { processType: 'beta' as const, config: betaConfig, countries: ['JP'], own: { betaLimit: 42 } },
  ])('gives a shared component the active $processType context', async (expected) => {
    configure(createProcess(expected.processType));
    await TestBed.inject(ApplicationInitStatus).donePromise;
    const step = instanceOf<TripStep>(await renderShell(), 'test-trip');

    expect(step.processType).toBe(expected.processType);
    expect(step.process().processKey).toBe(`${expected.processType}-1`);
    expect(step.config).toBe(expected.config);
    expect(step.store).toBe(TestBed.inject(ProcessStore));
    expect(step.lookups.countries().map((item) => item.value)).toEqual(expected.countries);

    const signals = Object.entries(step.lookups).filter(([key]) => key in expected.own);
    expect(Object.fromEntries(signals.map(([key, value]) => [key, value()]))).toEqual(expected.own);
    expect(Object.keys(step.lookups).sort()).toEqual(
      ['countries', 'cities', ...Object.keys(expected.own)].sort(),
    );

    const { context } = step;
    expect(context.processType).toBe(expected.processType);
    expect(context.process).toBe(step.process);
    expect(context.config).toBe(step.config);
    expect(context.store).toBe(step.store);
    expect(context.lookups.countries).toBe(step.lookups.countries);
  });

  it('updates a lookup signal that was read before the lookup resolved', async () => {
    const backend = configure(createProcess('alpha'));
    const release = backend.block('countries');
    const fixture = await renderShell();
    const { lookups } = instanceOf<TripStep>(fixture, 'test-trip');

    expect(lookups.countries()).toEqual([]);
    release();
    await vi.waitFor(() => expect(fixture.nativeElement.querySelectorAll('li')).toHaveLength(2));
    expect(backend.calls.filter((call) => call === 'countries')).toHaveLength(1);
  });

  it('does not request lookups that are only listed, and keeps the afterEnter order', async () => {
    const backend = configure(createProcess('alpha'));
    const release = backend.block('alphaNote');
    const fixture = await renderShell();
    const { lookups } = instanceOf<TripStep>(fixture, 'test-trip');

    expect(Object.keys(lookups)).toContain('late');
    expect('late' in lookups).toBe(true);
    // The blocked lookup keeps the application unstable, so `whenStable` cannot be used here.
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    expect(backend.calls).not.toContain('late');

    release();
    await TestBed.inject(ApplicationInitStatus).donePromise;
    expect(backend.calls.slice(-2)).toEqual(['onEnter with 2 countries', 'late']);
    expect(backend.calls).not.toContain('unused');
  });

  it('requests an `afterEnter` lookup early when its signal is accessed', async () => {
    const backend = configure(createProcess('alpha'));
    backend.block('alphaNote');
    const { lookups } = instanceOf<TripStep>(await renderShell(), 'test-trip');

    if (!('late' in lookups)) throw new Error('Expected the lookups of alpha.');
    const { late } = lookups;
    expect(late()).toBe(0);
    await vi.waitFor(() => expect(late()).toBe(7));
  });

  it('synchronizes the form with the store in both directions', async () => {
    configure(createProcess('alpha'));
    await TestBed.inject(ApplicationInitStatus).donePromise;
    const fixture = await renderShell();
    const step = instanceOf<TripStep>(fixture, 'test-trip');
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    await fixture.whenStable();
    expect(input.value).toBe('FR');
    expect(step.cityOptions()).toEqual(['Paris']);

    input.value = 'IT';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(step.process().country).toBe('IT');
    expect(step.cityOptions()).toEqual(['Rome', 'Milan']);

    step.store.updateProcess({ ...step.process(), country: 'FR' });
    await fixture.whenStable();
    expect(input.value).toBe('FR');
    expect(step.cityOptions()).toEqual(['Paris']);
  });

  it("resolves the component's own step when returning to the current step of the process", async () => {
    configure(createProcess('alpha', 'SUMMARY'));
    await TestBed.inject(ApplicationInitStatus).donePromise;
    const fixture = await renderShell();
    clickTab(fixture, 'Trip');
    await vi.waitFor(() => expect(fixture.nativeElement.querySelector('test-trip')).not.toBeNull());
    clickTab(fixture, 'Summary');
    await vi.waitFor(() => expect(fixture.nativeElement.querySelector('test-summary')).not.toBeNull());

    const { lookups } = instanceOf<SummaryStep>(fixture, 'test-summary');
    expect(Object.keys(lookups)).toEqual(['countries']);
  });

  it('fails explicitly without an active config or process', () => {
    const create = () => TestBed.runInInjectionContext(() => new SummaryStep());
    expect(create).toThrow('requires an active config');

    TestBed.inject(ConfigStore).setConfig(alphaConfig as never);
    expect(create).toThrow('requires an active process');
  });
});
