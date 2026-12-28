# The IMS Process Infrastructure: a Developer Guide

> **Who this is for.**
> - **A developer learning the infrastructure.** Read it from top to bottom. Each chapter builds on the previous one and ends with working code taken from the repository.
> - **An AI agent implementing a step**, for example the claim-details step described in [claim-details-spec/claim-details-spec.md](claim-details-spec/claim-details-spec.md). Treat every **Rule** box as binding. Treat every ❌ item as something that does not exist yet: do not assume it, and do not invent an API with that name.
>
> **What it describes.** The code in this repository on 28/12/2026 (commit `8aa5e6a` plus the uncommitted work in progress on the ambulatory claim-details step). Everything here was checked against the source and against a successful `ng build ims-app`. Where the infrastructure has a gap, the guide says so and gives the recommended interim approach.

**Status markers used throughout**

| Marker | Meaning |
|---|---|
| ✅ | Exists and works. Use it. |
| ⚠️ | Exists but is partial, has a known issue, or needs care. Read the note. |
| ❌ | Does not exist yet. The guide gives an interim approach or a proposed design. |

---

## Table of contents

1. [The big picture](#1-the-big-picture)
2. [Technology foundation](#2-technology-foundation)
3. [Layer 1: `common` (core models, adapter contracts, utilities)](#3-layer-1-common)
4. [Layer 2: process models (`fake-models`, `ims-models`)](#4-layer-2-process-models)
5. [Layer 3: bootstrapping an application](#5-layer-3-bootstrapping-an-application)
6. [Process configuration: the heart of the infrastructure](#6-process-configuration)
7. [Stores](#7-stores)
8. [Lifecycle: entering the process and entering a step](#8-lifecycle-entering-the-process-and-entering-a-step)
9. [Lookups](#9-lookups)
10. [The page shell and page components](#10-the-page-shell-and-page-components)
11. [Writing a step component](#11-writing-a-step-component)
12. [Forms](#12-forms)
13. [Immutable updates](#13-immutable-updates)
14. [Talking to the server (ims-app conventions)](#14-talking-to-the-server-ims-app-conventions)
15. [Styling](#15-styling)
16. [Recipes](#16-recipes)
17. [What the infrastructure does not contain yet](#17-what-the-infrastructure-does-not-contain-yet)
18. [Applying the infrastructure to the claim-details step](#18-applying-the-infrastructure-to-the-claim-details-step)
19. [Rules for AI implementers (checklist)](#19-rules-for-ai-implementers-checklist)
20. [Glossary](#20-glossary)
21. [File index](#21-file-index)

---

## 1. The big picture

### 1.1 What a "process management page" is

The application manages **processes**: an insurance claim, a loan, a holiday request in the fake app. One browser page shows **one process**. The server owns the process and sends it to the client as one large JSON object, the **process model**.

The page shows that process as two sets of tabs:

- **Steps** (right side in RTL). The workflow of the process: "פרטי תביעה", "מסמכים/מכתבים", "פוליסות", and so on. A step can be enabled or disabled, read-only or editable, and has hooks that run when the user enters it.
- **Infos** (left side in RTL). Read-only side panels: documents, history, remarks. They are not part of the workflow.

The process model carries the state of the workflow:

| Field | Meaning |
|---|---|
| `processType` | Which kind of process this is, for example `'AMBULATORY_HEALTH_CLAIM'`. It selects the configuration. |
| `processKey` | The process id. |
| `stepName` | The **furthest step reached** on the server. Steps up to it are enabled. |
| `selectedTab` | The step the user is looking at right now. |
| `step` | The 1-based index of `stepName`. |
| `taskName` | The server task the process is in (`REFERANT`, `APPROVAL`, `COMPLETED`, …). It drives read-only rules. |

### 1.2 The projects

| Project | Path alias | Role |
|---|---|---|
| [common](../projects/common) | `@common/models`, `@common/adapter`, `@common/utils` | Framework-free TypeScript: the base process type, the adapter contracts, immutable-update helpers. No Angular. |
| [infra](../projects/infra) | `@infra` | The Angular infrastructure: provider, bootstrapper, stores, lookups, shell, tabs, form controls, validators, styles. |
| [fake-models](../projects/fake-models) | `@fake-models` | Imaginary process models (holiday, radiant health) built on `common`. |
| [process-app](../projects/process-app) | — | A small demo app built on the fake models. The **reference for how the infra is meant to be used.** Run it with `?key=1` … `?key=6`. |
| [ims-models](../projects/ims-models) | `@ims-models` (`ImsModels`), `@ims-api-models` (`ImsApiModels`) | The real process models (ambulatory, nursing, …) and the server input/output types. |
| [ims-app](../projects/ims-app) | `@info-tabs` (shared info tab components) | The real application. Configurations exist for ambulatory and nursing processes; the step components are mostly placeholders. |

The aliases are declared in [tsconfig.json](../tsconfig.json). Always import through them (`import { Model } from '@common/models'`), not through long relative paths.

### 1.3 The architecture in one picture

```
            ┌──────────────── ims-app / process-app ────────────────┐
            │                                                       │
 URL ──►  InfraAdapter (yours)       ConfigRegistry (yours)          │
            │ login(), getProcess()    'TYPE' → () => import(config) │
            └───────────┬─────────────────────┬─────────────────────┘
                        │                     │
                        ▼                     ▼
            ┌──────────────────── infra ────────────────────────────┐
            │ BootstrapService.start()  (runs as an APP_INITIALIZER) │
            │   1. adapter.login(urlParams)      → LoginStore        │
            │   2. registry[processType]()       → ConfigStore       │
            │   3. adapter.getProcess(type, key) → ProcessStore      │
            │   4. processStore.enterProcess()                       │
            │        process onEnter → first step lookups + onEnter  │
            │                                                        │
            │ ProcessStore  (single source of truth: the process)    │
            │   stepsVm / infosVm  ← computed from process+config+login
            │   selectStep(), updateProcess(), …                     │
            │                                                        │
            │ <ims-shell>  renders step tabs + info tabs from the VMs │
            │   └ step component (yours)                             │
            │        this.imsForm() ◄─────────► ProcessStore.process │
            │        this.injectActiveLookups() ──► LookupsService  │
            └────────────────────────────────────────────────────────┘
```

### 1.4 The mental model (memorise this)

1. **The process object in `ProcessStore` is the single source of truth.** Every screen shows it, every form edits it, every server call sends it.
2. **The process is immutable.** You never change it in place. You produce a new process and publish it with `updateProcess` (or by returning it from a hook).
3. **The configuration is declarative.** One config per process type says which steps exist, which component renders each one, which lookups each one needs, what runs on entry, and when a step is enabled or read-only.
4. **Components are views.** A step component reads the process from the store, edits it through a form that writes back to the store, and calls services for server work.
5. **Everything is signals.** State is in signal stores, derived state is `computed`, async data is a `resource`.

---

## 2. Technology foundation

| Technology | Version | Used for |
|---|---|---|
| Angular | 22.1 | Standalone components, signals, `@Service()`, OnPush by default. Conventions are in [AGENTS.md](../AGENTS.md). |
| `@ngrx/signals` | 22 | `signalStore` for ConfigStore, LoginStore, ProcessStore. |
| `@angular-architects/ngrx-toolkit` | 22 | `withDevtools` (Redux DevTools), `updateState` (named actions), `withMutations` / `rxMutation` (async operations with pending state). |
| `@angular/forms/signals` | 22.1 | Signal Forms: `form()`, schema rules, `[formField]`, `FormValueControl`. |
| `immer` | 11 | Deep immutable updates (`mutate`). |
| `@angular/aria` | 22.1 | Headless accessible widgets. The infra tabs use `@angular/aria/tabs`. Also available: accordion, combobox, grid, listbox, menu, toolbar, tree. |

Conventions from [AGENTS.md](../AGENTS.md) that the infra code follows and that you must follow too:

- Standalone components. Do not set `standalone: true` or `changeDetection: OnPush` (both are defaults in v22).
- `input()`, `output()`, `model()`, `computed()`, `linkedSignal()`; no decorators for inputs.
- `@Service()` for singleton services (instead of `@Injectable({providedIn: 'root'})`), `inject()` instead of constructor injection.
- Native control flow (`@if`, `@for`), `class`/`style` bindings instead of `ngClass`/`ngStyle`.
- Signal Forms for new forms.

---

## 3. Layer 1: `common`

`common` is pure TypeScript. It is imported as three namespaces.

### 3.1 `Model` (`@common/models`): the base process type

[core.types.ts](../projects/common/models/core.types.ts):

```ts
export interface BaseProcess<T extends string = string> {
  readonly processType: T;          // the discriminator
  readonly processKey: string;
  readonly stepName: string;        // furthest step reached
  readonly selectedTab: string;     // step on screen
  readonly step: number;
  readonly taskName: TaskName;
  readonly insuredVerified: boolean;
  readonly module: Module;
  readonly company: Company;
  readonly insured: Insured;        // { identity: number }
}
```

Every process model extends `BaseProcess<'its-type-key'>`. The type parameter makes `processType` a **literal type**, which lets TypeScript tell processes apart.

Type helpers:

| Helper | What it does | Example |
|---|---|---|
| `ProcessMapper` | Alias of `BaseProcess`. Names "a union of all process types an app knows". | `type FakeMapper = AnyHolidayProcess \| RadiantHealthProcess` |
| `ProcessTypeKeys<M>` | The union of `processType` literals in mapper `M`. | `ProcessTypeKeys<FakeMapper>` = `'holiday' \| 'holiday-cont' \| 'radiant-health'` |
| `ProcessOf<M, K>` | The member of `M` whose `processType` is `K`. | `ProcessOf<FakeMapper, 'holiday'>` = `HolidayProcess` |
| `ProcessType<P>` | `P['processType']`. | |

Constants (each is an `as const` array plus a union type): `COMPANIES` / `Company`, `TASK_NAMES` / `TaskName`, `MODULES` / `Module`, `KNOWN_TAB_NAMES` / `KnownTabName` (`'APPROVAL_AUTHORITY' | 'DOCTOR_DECISION'`, step names the infra treats specially).

Value types: `CodeValue { code: number; value: string }` and `BankAccount { bank, branch, accountNumber }`.

> ⚠️ **`Model.TaskName` is incomplete.** It lists only `APPROVAL`, `COMPLETED`, `CANCELED`, `CLERK`, `REFERANT`. The real server also sends `CLAIM_DETAILS`, `DOCTOR_DECISION` and many others (see `ImsModels.TaskName` in [unions.ts](../projects/ims-models/models/unions.ts)). Comparisons such as `process.taskName === 'DOCTOR_DECISION'` do not type-check against `Model.TaskName`. The existing code works around this with `string[].includes(...)` ([common-predicates.ts](../projects/ims-app/src/app/services/common-predicates.ts)). Do the same, or widen the type in `common` as a deliberate change.

### 3.2 `Adapter` (`@common/adapter`): what your app must provide

The infra does not know how to log in or load a process. Your app implements two calls ([login.adapter.ts](../projects/common/adapter/login.adapter.ts), [get-process.adapter.ts](../projects/common/adapter/get-process.adapter.ts)):

```ts
interface LoginInput  { readonly params: Record<string, string>; }  // URL query + hash params
interface LoginOutput<M> {
  readonly processType: ProcessTypeKeys<M>;
  readonly processKey: string;
  readonly userInfo: UserInfo;        // { displayName, isDoctor, userId, loginResultCode }
  readonly processDisabled?: boolean; // e.g. locked by another user → every step read-only
  readonly isHistorical?: boolean;    // → every step read-only
}

interface GetProcessInput<M>  { readonly processType: ProcessTypeKeys<M>; readonly processKey: string; }
interface GetProcessOutput<M> { readonly process: ProcessOf<M, ProcessTypeKeys<M>>; }
```

### 3.3 Utilities (`@common/utils`)

| Utility | File | Purpose |
|---|---|---|
| `update`, `updateIf`, `updateMany`, `updateManyIf`, `updateAt`, `reduceObject`, `reduceArray` | [immutables.ts](../projects/common/utils/immutables.ts) | Shallow-merge helpers for immutable updates with predicates. See [§13](#13-immutable-updates). |
| `mutate(data, draft => { … })` | same | Immer `produce`. The preferred way to make deep changes. |
| `Maybe<T>` | same | `T \| null \| undefined`. |
| `MaybePromise<T>`, `resultOfMaybePromise` | [promises.ts](../projects/common/utils/promises.ts) | Hooks and lookup getters may be sync or async. |
| `Promises.delay(ms, description)` | same | Fake latency for demos and tests. |
| `Override<Base, Patch>` | [typescript.ts](../projects/common/utils/typescript.ts) | Replace property types of a type. |
| `isUnion<T>(str, literal)` | same | Narrow a `string` to a literal (used for known tab names). |
| `getUrlParams()` | [urls.ts](../projects/common/utils/urls.ts) | Merge `?a=1` and `#/x?b=2` params. The bootstrapper passes them to `adapter.login`. |

---

## 4. Layer 2: process models

### 4.1 The pattern (fake models)

[holiday-process.ts](../projects/fake-models/models/holiday-process.ts) shows the whole pattern in a few lines:

```ts
import { Model } from '@common/models';

// 1. Shared fields of a family of processes, generic over the type key.
export interface HolidayProcessBase<T extends string> extends Model.BaseProcess<T> {
  readonly vacationType: VacationType;
  readonly preferredActivity: Model.CodeValue | null;
  readonly destination: string;
  readonly bookingDeadline: number | null;     // dates are epoch-ms numbers
  readonly policies: readonly HolidayPolicy[]; // arrays are readonly too
  // …
}

// 2. One concrete interface per process type, fixing the key and the '@class'.
export interface HolidayProcess extends HolidayProcessBase<'holiday'> {
  '@class': 'HolidayProcess';
}
export interface HolidayContProcess extends HolidayProcessBase<'holiday-cont'> {
  '@class': 'HolidayContProcess';
}

// 3. A union for the family, used by configs that serve both types.
export type AnyHolidayProcess = HolidayProcess | HolidayContProcess;
```

and [fake-mapper.ts](../projects/fake-models/models/fake-mapper.ts) declares the app-wide union:

```ts
export type FakeMapper = AnyHolidayProcess | RadiantHealthProcess;
```

**Rules for models**

- Every field is `readonly`; arrays are `readonly T[]`.
- Dates are epoch-millisecond `number`s.
- Nullable fields say so (`number | null`). The form controls write `null` for an empty input ([§12.2](#122-the-controls)), so the model must allow it.
- The `'@class'` literal is the Java class name the server expects back. Never drop it.

### 4.2 The real models (`ims-models`)

The real hierarchy mirrors the Java classes. The authoring rules are in [models/CLAUDE.md](../projects/ims-models/models/CLAUDE.md). The ambulatory chain is:

```
Model.BaseProcess<T>
  └ IBaseProcess<T>                       (+ approval)                common/i-base-process.ts
     └ BaseClaimProcess<T>                (+ superClaim, referantUserName, claimDetailsUpdated, …)
        └ BaseHealthClaimProcess<T>       (+ policies, superClaim: HealthSuperClaim, …)
           └ IBaseAmbulatoryHealthClaimProcess<T>   (+ superClaim: AmbulatorySuperClaim)
              ├ AmbulatoryHealthClaimProcess      '@class' …AmbulatoryHealthClaimProcess,     key 'AMBULATORY_HEALTH_CLAIM'
              └ AmbulatoryHealthClaimContProcess  '@class' …AmbulatoryHealthClaimContProcess, key 'AMBULATORY_HEALTH_CLAIM_CONT'

SuperClaim → HealthSuperClaim → AmbulatorySuperClaim (operativeClaims: AmbulatoryOperativeClaim[])
OperativeClaim → HealthOperativeClaim → AmbulatoryOperativeClaim
```

Everything is exported through one namespace:

```ts
import { ImsModels } from '@ims-models';

ImsModels.AnyAmbulatoryProcess   // AmbulatoryHealthClaimProcess | AmbulatoryHealthClaimContProcess
ImsModels.AnyHealthProcess
ImsModels.AnyNursingProcess
ImsModels.AnyProcess             // the app-wide mapper used by ims-app
ImsModels.AnyAmbulatoryProcessKey
```

The unions are in [exported-types.ts](../projects/ims-models/models/exported-types.ts). Java enums become `as const` arrays in [unions.ts](../projects/ims-models/models/unions.ts).

The server contracts live in `@ims-api-models` ([get-process-data.ts](../projects/ims-models/api-models/get-process-data.ts)):

```ts
interface BaseOutput { resultCode: number; resultDesc: string; messages: Message[]; failed: boolean; }
interface GenericBaseOutput<T> extends BaseOutput { data: T; }
interface ProcessServiceOutput<M, K> extends BaseOutput { baseProcess: ProcessOf<M, K>; invalidTabsList: string[]; data: any; }
const ServerResultCode = { SUCCESS: 0, FAILED: -99, VALIDATION_ERROR: -90, INVALID_FIELD_VALIDATION_ERROR: 60 };
```

Lookup responses have their own types, for example `HealthClaimDetailsComboListOutput` ([health-claim-details-combo-list-output.ts](../projects/ims-models/api-models/lookups/health-claim-details-combo-list-output.ts)).

> ⚠️ **Three "code/value" types exist.** Pick the right one:
>
> | Type | Shape | Works with `codeValueOptions` / `codeValueCodeOptions`? |
> |---|---|---|
> | `Model.CodeValue` (common) | `{ code: number; value: string }` | ✅ yes, it is the type they are written for |
> | `ImsModels.CodeValueDynamic` | `{ readonly code: number; readonly value: string }` | ✅ yes (same shape) |
> | `ImsModels.CodeValue` | `{ code: number \| null; value: string \| null }` | ❌ no, nullable fields do not fit |
>
> This is why the work in progress changes `HealthOperativeClaim.hmoID` to `CodeValueDynamic`.

> ⚠️ **The ims models are not yet aligned with the spec.** For example `SuperClaim.medicalEventDate`, `submitedBy`, `sendSMSFlag` and `HealthOperativeClaim.numOfChild`, `externalInsurerId`, `reasonForOpenClaim` are typed as non-nullable, while the spec's data model ([spec §11](claim-details-spec/claim-details-spec.md#11-data-model)) says they can be `null`. Claim-line fields used by the step (`serviceDate`, `invoiceDate`) are missing. **Fix the model types first**, before writing the step.

---

## 5. Layer 3: bootstrapping an application

### 5.1 Provide the infrastructure

The whole infra is wired with one call. The demo app, [process-app/app.config.ts](../projects/process-app/src/app/app.config.ts):

```ts
import { provideInfra, withAdapter, withConfigs } from '@infra';
import type { FakeDefinitions } from '../processes-models';   // type-only, see below

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideInfra(
      withAdapter(InfraAdapterService),          // your login/getProcess implementation
      withConfigs<FakeModels.FakeMapper, FakeDefinitions>({   // process type → lazy config loader
        'holiday':        () => import('./processes/holiday/config').then(m => m.holidayConfig),
        'holiday-cont':   () => import('./processes/holiday/config').then(m => m.holidayContConfig),
        'radiant-health': () => import('./processes/radiant-health/config').then(m => m.radiantHealthConfig),
      }),
    ),
  ],
};
```

`provideInfra` registers three things ([provide-infra.ts](../projects/infra/src/lib/provider/provide-infra.ts)):

1. `INFRA_ADAPTER_TOKEN` → your adapter class.
2. `CONFIG_REGISTRY_TOKEN` → your registry object.
3. An **app initializer** that awaits `BootstrapService.start()`. Angular does not render the app until it finishes, so the first screen already has a loaded process and an entered first step.

Every process type the app can open needs a registry entry. Configs are loaded lazily, so each process type's code is a separate chunk.

Pass both type arguments to `withConfigs`: each loader is then checked against the definition of its process type ([§6.1](#61-creating-a-config)). Import the definitions type with `import type`; importing the `fakes` object here would move the forms code into the initial bundle.

The real app does the same, after loading a JSON server config first ([ims-app/main.ts](../projects/ims-app/src/main.ts), [ims-app/app.config.ts](../projects/ims-app/src/app/app.config.ts)):

```ts
// main.ts
const jsonServerConfig = await load<JsonAppServerConfig>('./config/app-server-config.json');
const staticConfig = buildAppStaticConfig(jsonServerConfig);   // builds every service URL
await bootstrapApplication(App, appConfig(staticConfig));

// app.config.ts
export const appConfig: ApplicationConfigBuilder = (appconfig) => ({
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(),
    { provide: APP_STATIC_CONFIG, useValue: appconfig },      // URLs for API services
    provideInfra(
      withAdapter(InfraAdapterService),
      withConfigs({
        AMBULATORY_HEALTH_CLAIM:      () => import('./processes/claims/health/ambulatory/config').then(m => m.ambulatoryConfig),
        AMBULATORY_HEALTH_CLAIM_CONT: () => import('./processes/claims/health/ambulatory/config').then(m => m.ambulatoryContConfig),
        NURSING:      () => import('./processes/claims/life/nursing/config').then(m => m.nursingConfig),
        NURSING_CONT: () => import('./processes/claims/life/nursing/config').then(m => m.nursingContConfig),
      }),
    ),
  ],
});
```

### 5.2 Implement the adapter

An adapter is a `@Service()` that implements `InfraAdapterBase<YourMapper>` ([infra-adapter.ts](../projects/infra/src/lib/services/injected/infra-adapter.ts)). The fake one ([process-app/infra-adapter.service.ts](../projects/process-app/src/app/services/infra-adapter.service.ts)):

```ts
@Service()
export class InfraAdapterService implements InfraAdapterBase<FakeModels.FakeMapper> {
  async login(input: Adapter.LoginInput): Promise<Adapter.LoginOutput<FakeModels.FakeMapper>> {
    const process = MOCK_PROCESSES.find(p => p.processKey.includes(input.params['key'])) ?? MOCK_PROCESSES[0];
    return {
      processKey: process.processKey,
      processType: process.processType,
      processDisabled: process.taskName === 'COMPLETED' || process.taskName === 'CANCELED',
      userInfo: { displayName: 'רחוק ישראלי', isDoctor: false, userId: 'user-123', loginResultCode: 0 },
    };
  }

  async getProcess(input: Adapter.GetProcessInput<FakeModels.FakeMapper>) {
    const process = MOCK_PROCESSES.find(p => p.processType === input.processType && p.processKey === input.processKey);
    if (!process) throw new Error(`Process not found`);
    return { process };
  }
}
```

The real adapter ([ims-app/infra-adapter.service.ts](../projects/ims-app/src/app/services/infra-adapter.service.ts)) logs in with `?tkn=<base64 JSON>` (internal) or `?sessionManagerId=…` (external), stores the auth data in `sessionStorage` through `AuthStoreService`, and loads an existing process (`getProcess`) or creates a new one (`createProcess`) depending on whether a process key was provided.

### 5.3 The root component

The root component only places the shell ([process-app/app.html](../projects/process-app/src/app/app.html)):

```html
<ims-shell>
  <ims-top-bar></ims-top-bar>
  <ims-insured-header></ims-insured-header>
</ims-shell>
```

```ts
@Component({ selector: 'app-root', imports: [Shared, PageComponents], templateUrl: './app.html', styleUrl: './app.scss' })
export class App {}
```

The shell projects `<ims-top-bar>` and `<ims-insured-header>` and renders the step and info tabs itself ([§10](#10-the-page-shell-and-page-components)).

### 5.4 What happens at startup

[bootstrap.service.ts](../projects/infra/src/lib/services/bootstrap.service.ts):

```
BootstrapService.start()
 ├─ login = adapter.login({ params: getUrlParams() })
 ├─ config = await registry[login.processType]()      // lazy import of the config chunk
 ├─ { process } = adapter.getProcess({ processType, processKey })
 ├─ LoginStore.setLoginData(login)
 ├─ ConfigStore.setConfig(config)
 ├─ ProcessStore.resetProcess(process)
 └─ ProcessStore.enterProcess()
      ├─ config.onEnter(process)  → new process stored        (process-level hook)
      └─ enter the selected step (see §8):
           requiredLookups 'before'  → awaited
           step.onEnter(process)     → new process stored
           requiredLookups 'afterEnter' → awaited
```

---

## 6. Process configuration

A **process configuration** (`ProcessConfig`) is a plain object that describes one process type. It is the main thing you write when you add a process.

### 6.1 Creating a config

A config file has two statements. The first is the **definition**: everything about the process except the step components. The second attaches the components. From [holiday/config.ts](../../projects/process-app/src/app/processes/holiday/config.ts), trimmed:

```ts
export const holiday = defineProcess<FakeModels.AnyHolidayProcess>()((processType) => ({
  processName: processType === 'holiday' ? 'Holiday Process' : 'Holiday Continuation Process',
  verifyInsured: true,
  lookups: {
    days: { default: [], getter: (process) => inject(FakeService).getDays(process) },
    // …
  },
  steps: {
    ENTER: { label: 'כניסה', requiredLookups: ['vacationTypes', /* … */] },
    REQUEST: { label: 'טופס בקשה', requiredLookups: ['days'], overrideIsEnabled: (process) => [/* … */] },
    SCHEDULE: { label: 'לוח זמנים', onEnter: async (process) => { /* … */ } },
    // …
  },
  infos: [/* … */],
}));

const holidayBuilder = holiday.withComponents({
  ENTER: HolidayEntry,
  REQUEST: HolidayRequest,
});

export const holidayConfig = holidayBuilder('holiday');
export const holidayContConfig = holidayBuilder('holiday-cont');
```

- `steps` is an object. The key is the server step name, and the order of the entries is the order of the tabs. (JavaScript moves keys that are whole numbers, such as `'1'`, to the front.)
- Steps without a component are left out of `withComponents` and show the `DefaultStep` debug view.
- A definition can describe one process type or several (a process and its continuation, for example). The factory receives the type it is being built for, so parts can differ per type.

> **Why are the components separate?** A step component gets its lookup types from the definition ([§11.1](#111-the-minimum)). If the definition contained the component, each type would depend on the other, and TypeScript rejects that. For the same reason, two things do not work inside the definition:
> - `component` on a step.
> - An inline hook that **returns** something computed from `fakes.injectLookups`. Move such a hook to a function with a declared return type, like the one below.

**Shared definitions.** If a definition describes several process types, its `onEnter` hooks must return the same process type they receive. Write shared hook functions as generics:

```ts
export async function onEnterHolidayStep<P extends FakeModels.AnyHolidayProcess>(process: P): Promise<P> {
  return { ...process, isInThePast: false };
}
```

**The application binding.** Map every process type to its definition once per app ([process-app/processes-models.ts](../../projects/process-app/src/processes-models.ts)). Use type-only imports, so that the configs stay in their lazy chunks:

```ts
import type { holiday } from './app/processes/holiday/config';
import type { radiantHealth } from './app/processes/radiant-health/config';

export type FakeDefinitions = {
  readonly 'holiday': typeof holiday;
  readonly 'holiday-cont': typeof holiday;
  readonly 'radiant-health': typeof radiantHealth;
};
export const fakes = processes<FakeModels.FakeMapper, FakeDefinitions>();
export const processStep = fakes.processStep;
```

The bound object provides `processStep` ([§11.1](#111-the-minimum)) and `injectLookups` ([§9.3](#93-reading-lookups)). See [config.lib.ts](../../projects/infra/src/lib/services/configuration/config.lib.ts).

**What is checked.** The compiler rejects a required lookup that is not declared, a lookup default that does not match its getter, a component attached to an unknown step or to a step it was not written for, and a component that does not support every process type of the definition.

> ⚠️ The `ims-app` examples in this guide show the older layout, where `steps` was a list with `name` and `component` in each item.

### 6.2 `ProcessConfig` fields

[config.model.ts](../projects/infra/src/lib/services/configuration/config.model.ts):

| Field | Type | Required | Meaning |
|---|---|---|---|
| `processName` | `string` | yes | Display name. |
| `steps` | `ProcessStep[]` | yes | The step tabs, **in order**. Written as an object in the definition ([§6.1](#61-creating-a-config)). The order defines the enable-by-index rule and `step` numbers. |
| `infos` | `ProcessInfo[]` | yes | The info tabs, in order. |
| `verifyInsured` | `boolean` | yes | If `true` and `process.insuredVerified` is `false`, every step that is not `alwaysEnabled` is disabled. |
| `overrideIsEnabled` | `ProcessPredicate` | no | Process-wide enable rule (used when the step has no own rule). |
| `overrideReadonly` | `ProcessPredicate` | no | Process-wide read-only rule (used when the step has no own rule). |
| `onEnter` | `(process) => P \| Promise<P>` | no | Runs once when the process is opened. Returns the new process. |
| `lookups` | `{ [key]: { default, getter } }` | yes, may be `{}` | The lookup registry for this process ([§9](#9-lookups)). |

### 6.3 `ProcessStep` fields

| Field | Type | Meaning |
|---|---|---|
| `name` | `string` | The server step name (`'CLAIM_DETAILS'`). In the definition it is the key of the step. Compared with `process.stepName` and `process.selectedTab`. |
| `label` | `string` | Tab text. |
| `component` | step component | A component that extends `processStep<P, S>()` for this process type and step ([§11.1](#111-the-minimum)). Attached with `withComponents`. If omitted, the infra shows `DefaultStep`, a debug view that explains why each step is enabled or read-only. |
| `alwaysEnabled` | `boolean` | Enabled no matter what. |
| `overrideIsEnabled` | `ProcessPredicate` | Step-specific enable rule. |
| `overrideReadonly` | `ProcessPredicate` | Step-specific read-only rule. |
| `onEnter` | `(process) => P \| Promise<P>` | Runs every time the user enters the step. Returns the new process. |
| `requiredLookups` | `(key \| { key, timing: 'afterEnter' })[]` | Lookups to load before (default) or after `onEnter`. |
| `onComplete` | `(process) => OnCompleteResult \| Promise<…>` | ⚠️ **Declared but never called.** See [§17](#17-what-the-infrastructure-does-not-contain-yet). |

> Extra properties on a step, such as the `id: 1` used in the ims configs, are accepted by the compiler and ignored by the infra.

> ❌ There is no `overrideIsVisible` on steps. Step visibility has a single built-in rule ([§6.6](#66-how-the-infra-decides-enabled-read-only-visible-and-selected)).

### 6.4 `ProcessInfo` fields

| Field | Meaning |
|---|---|
| `id` | Tab id (any string). `processStore.selectInfo(id)` selects it. |
| `label` | Tab text. |
| `component` | Panel component (`DefaultStep` if omitted). |
| `overrideIsEnabled` | Predicate. |
| `overrideIsVisible` | Predicate. A hidden info tab is removed. |

### 6.5 Predicates

All enable/read-only/visible rules have the same signature:

```ts
type ProcessPredicate<P> = (process: P, login: Adapter.UserInfo) => [boolean, string];
```

The string is a human-readable **reason**. It appears in `stepsVm().debugComments` and in the `DefaultStep` debug view. Always write a meaningful reason; it is how you debug "why is this tab disabled?".

```ts
// ims-app/processes/claims/health/health-predicates.ts
export const hasPayments: ProcessPredicate<ImsModels.AnyHealthProcess> = (process) => [
  !!(process.superClaim?.operativeClaims[0]?.payments?.length > 0),
  'There must be payments in the process',
];

export const overrideReadonlyForAllTabs: ProcessPredicate<ImsModels.AnyHealthProcess> = (process, login) => {
  if (!isEditableTask(process)) return [true, 'The process is not editable'];
  if (login.loginResultCode === -95) return [true, 'The user has no permission'];
  return [false, 'The process is editable'];
};
```

Predicates are evaluated inside a `computed`, so they must be **pure and synchronous**: no `inject()`, no server calls.

### 6.6 How the infra decides enabled, read-only, visible and selected

All of this is computed by `buildProcessStepsVm` ([steps.helpers.ts](../projects/infra/src/lib/stores/process/view-models/steps/steps.helpers.ts)) whenever the process, config, overrides or login change. The first matching rule wins.

**Visible**
- A step named `APPROVAL_AUTHORITY` is visible only when `taskName` is `APPROVAL`, `CANCELED` or `COMPLETED`.
- Every other step is visible.

**Enabled**
1. `alwaysEnabled` → enabled.
2. `config.verifyInsured && !process.insuredVerified` → disabled.
3. Global override: `enableAllSteps()` → enabled; `disableAllSteps()` → disabled.
4. `step.overrideIsEnabled` → its result.
5. `config.overrideIsEnabled` → its result.
6. By index: enabled if the step's position in `config.steps` ≤ the position of `process.stepName`.

> ⚠️ If `process.stepName` is not one of the configured step names, rule 6 disables every step that is not `alwaysEnabled`.

**Read-only**
1. Process closed for editing (`LoginStore.processDisabled`, or `taskName` is `COMPLETED` or `CANCELED`) → read-only.
2. `isHistorical` → read-only.
3. `userInfo.isDoctor` and the step is not `DOCTOR_DECISION` → read-only.
4. `taskName === 'APPROVAL'` and the step is not `APPROVAL_AUTHORITY` → read-only.
5. `step.overrideReadonly` → its result.
6. `config.overrideReadonly` → its result.
7. Otherwise editable.

**Selected (active)**
1. The step whose name is `process.selectedTab`;
2. else the step whose name is `process.stepName`;
3. else the first step.

If that step is invisible, the first visible step is selected. Selection does not check `isEnabled`.

### 6.7 A complete annotated config

The ambulatory config ([ambulatory/config.ts](../projects/ims-app/src/app/processes/claims/health/ambulatory/config.ts)), trimmed. It still shows the older layout; now `steps` is an object and the components are attached separately ([§6.1](#61-creating-a-config)). For a current example see [holiday/config.ts](../../projects/process-app/src/app/processes/holiday/config.ts).

```ts
export const ambulatoryBuilder = ims.builder<ImsModels.AnyAmbulatoryProcess>()((processType) => ({
  processName: processType === 'AMBULATORY_HEALTH_CLAIM' ? 'תביעת בריאות אמבולטורי' : 'תביעת בריאות אמבולטורי - המשך',
  verifyInsured: false,

  // Runs once, when the process opens.
  onEnter: async (process) => enterProcess(process),

  // Every lookup this process can use. Types are inferred from `default`/`getter`.
  lookups: {
    claimDetailsCodeValue: {
      default: {} as ImsApiModels.HealthClaimDetailsComboListOutput,
      getter: (process) => getClaimDetailsCodeValue(process),       // async, calls the server
    },
    accountOwnerRelationTypesList: {
      default: [] as ImsModels.CodeValueDynamic[],
      getter: () => [{ code: 7, value: 'עורך דין' }, /* … */],      // sync, static list
    },
    // …
  },

  steps: [
    { name: 'CLAIM_DETAILS', label: 'פרטי תביעה', alwaysEnabled: true,
      requiredLookups: ['claimDetailsCodeValue'], component: ClaimDetailsStepComponent },
    { name: 'DOCUMENTS_INTEGRITY', label: 'מסמכים/מכתבים', alwaysEnabled: true, component: DocumentsStepComponent },
    { name: 'INSURED_REQUESTS', label: 'בקשות המבוטח', component: InsuredRequestsStepComponent,
      requiredLookups: [{ key: 'insuredRequestsCodeValue', timing: 'afterEnter' }] },
    { name: 'POLICIES', label: 'פוליסות', component: PoliciesStepComponent,
      onEnter: async (process) => enterPoliciesStep(process) },
    { name: 'DECISION', label: 'החלטה', component: DecisionStepComponent,
      requiredLookups: ['decisionStepLookups', { key: 'eventsDescriptionList', timing: 'afterEnter' }],
      onEnter: async (process) => enterDecisionStep(process) },
    { name: 'PAYMENTS', label: 'תשלומים', component: PaymentsStepComponent,
      overrideIsEnabled: (process, l) => hasPayments(process, l) },
    { name: 'APPROVAL_AUTHORITY', label: 'גורם מאשר', component: ApprovalStepComponent,
      requiredLookups: ['decisionStepLookups'], onEnter: async (process) => enterApprovalStep(process) },
  ],

  infos: [
    { id: 'document-info', label: 'מסמכים', component: DocumentsInfoComponent },
    { id: 'enquiries', label: 'שאילתות', component: EnquiriesInfoComponent },
    // …
  ],

  overrideReadonly: (process, l) => overrideReadonlyForAllTabs(process, l),
}));
```

Notice the style: the config only **references** functions. The logic lives in `services/process-management.ts` (hooks), `services/*-lookups.ts` (lookup getters) and `*-predicates.ts` (rules). Keep configs readable this way.

---

## 7. Stores

There are three root signal stores ([stores/](../projects/infra/src/lib/stores)). All use `withDevtools`, so every change appears as a named action in Redux DevTools (`[Process] Update Process`, `[Process] Select Step`, …). This is the first place to look when debugging.

### 7.1 `ConfigStore` and `LoginStore`

| Store | State | Derived | Methods |
|---|---|---|---|
| `ConfigStore` | `config: ProcessConfig \| null` | `configVm` (config with defaults filled in) | `setConfig` |
| `LoginStore` | `userInfo`, `processDisabled`, `isHistorical` | — | `setLoginData`, `setUserInfo`, `setProcessDisabled`, `setIsHistorical` |

You rarely touch these directly; the bootstrapper fills them. `LoginStore` is not exported from `@infra`.

### 7.2 `ProcessStore`

[process.store.ts](../projects/infra/src/lib/stores/process/process.store.ts). Inject it typed to your process:

```ts
readonly #store = injectProcessStore<ImsModels.AnyAmbulatoryProcess>();
```

`injectProcessStore<P>()` returns the same root instance, typed so that `process` is a `DeepSignal<P>` and `updateProcess` takes a `P`. `P` can be a union.

**State and derived signals**

| Member | Type | Meaning |
|---|---|---|
| `process` | `DeepSignal<P>` | The process. `store.process()` is the whole object; `store.process.superClaim()` is a nested signal. |
| `selectedInfoId` | `Signal<string>` | Raw selected info id. |
| `overrides` | `Signal<'enable' \| 'disable' \| null>` | Global step override. |
| `stepsVm` | `Signal<ProcessStepsVm>` | Steps view model: `{ steps: StepVm[], selectedStep, selectedStepName, selectedStepIndex, debugComments }`. |
| `infosVm` | `Signal<ProcessInfosVm>` | `{ infos: InfoVm[], selectedInfo, selectedInfoId, selectedInfoIndex }`. |
| `isProcessDisabled` | `Signal<boolean>` | Locked, completed or canceled. |
| `isBusy` | `Signal<boolean>` | True while the process or a step is being entered. The shell shows its busy overlay from this. |

A `StepVm` has the config fields plus `stepIndex` (1-based), `isEnabled`, `isActive`, `isReadonly`, `debugComments` and `model` (the raw `ProcessStep`).

**Methods**

| Method | Effect |
|---|---|
| `updateProcess(p)` | Replace the process. Use after any change (form edits call it for you). |
| `resetProcess(p)` | Same effect, different action name. Used when a process is loaded. |
| `selectStep(name)` | Async. Sets `selectedTab`, then runs the step entry sequence ([§8](#8-lifecycle-entering-the-process-and-entering-a-step)). This is what a tab click does. |
| `setCurrentStep(name)` | Sets `stepName`, `step` and `selectedTab` to that step. Steps after it become disabled by the index rule. Does **not** run `onEnter`. |
| `selectInfo(id)` | Select an info tab (hooks may call it, see the nursing hooks). |
| `enableAllSteps()` / `disableAllSteps()` | Set the global override. ❌ There is no method to clear it. |
| `enterProcess()` | Used by the bootstrapper. Do not call it yourself. |

Members starting with `_` (`_onEnterStep`, `_runner`, `_config`, …) are internal.

> ⚠️ **Known issue in `selectStep`.** Its updater ([process.updaters.ts](../projects/infra/src/lib/stores/process/process.updaters.ts)) returns early when the clicked step equals `process.stepName` (it looks copied from `setCurrentStep`, where that check is correct). So when the user clicks the step that equals `stepName`, `selectedTab` is not updated in the store, but that step's `onEnter` still runs. Keep this in mind if `selectedTab` matters to you (it is sent to the server inside the process).

---

## 8. Lifecycle: entering the process and entering a step

### 8.1 The sequence

```
selectStep('POLICIES')                       ← tab click (or your code)
 ├─ updateState: process.selectedTab = 'POLICIES'
 │     → the shell immediately renders the POLICIES component
 └─ _onEnterStep({ originalStep, nextStep })  (queued: one entry at a time)
      ├─ skip everything if originalStep === nextStep
      ├─ await lookups listed without timing         (in parallel)
      ├─ if step.onEnter: process = await step.onEnter(currentProcess)
      │     → updateState('[Process] Step Entered Successfully')
      └─ await lookups with timing 'afterEnter'
```

While this runs, `store.isBusy()` is `true` and the shell covers the page with `<ims-busy>`.

### 8.2 Writing a hook

A hook receives the current process and returns the next one. The ambulatory process hook ([process-management.ts](../projects/ims-app/src/app/processes/claims/health/ambulatory/services/process-management.ts)):

```ts
export async function enterProcess(process: ImsModels.AnyAmbulatoryProcess) {
  const policies = process.policies;
  if (policies && policies.length > 0) {
    const api = inject(AmbulatoryApiService);        // inject BEFORE the first await
    const dataService = inject(AmbulatoryDataService);
    const res = await api.getPoliciesMetaData(policies, process.superClaim.operativeClaims[0].eventId,
                                              process.superClaim.medicalEventDate);
    dataService.queryPoliciesMetaData.set(res.data); // non-process state goes to a data service
    dataService.policiesMetaData.set(res.data);
  }
  return process;                                     // ALWAYS return a process
}
```

and a hook that replaces the process with the server's version, from the nursing config:

```ts
export async function enterPoliciesStep(process: ImsModels.AnyNursingProcess) {
  const api = inject(NursingApiService);
  const processStore = injectProcessStore<ImsModels.AnyNursingProcess>();
  const res = await api.enterPoliciesStep(process);
  processStore.selectInfo('claim-management');        // hooks may drive the UI
  return res.baseProcess;                              // the server's process becomes the new process
}
```

> **Rule: hooks**
> 1. **Always return a process.** The return value replaces the store's process. Returning `undefined` breaks the page.
> 2. **Call `inject()` (and `injectProcessStore()`, `getLookup()`) before the first `await`.** Hooks run inside `runInInjectionContext` with the root injector, and that context only covers the synchronous part of the function.
> 3. **Do not call `updateProcess` inside a hook.** The returned value overwrites whatever you stored.
> 4. **Build the result from the `process` argument** (or from the server response), with immutable updates.
> 5. **Errors are swallowed.** A thrown error is logged to the console (`Error entering step:`), the process stays unchanged, and the user sees nothing. ❌ There is no error UI yet. If the user must see a failure, handle it inside the hook.
> 6. Only root-level services (`@Service()`) can be injected; component providers are not visible.

### 8.3 Where things go: process vs. data service vs. component

| Kind of state | Where | Example |
|---|---|---|
| Anything the server receives or sends back as part of the process | The process, in `ProcessStore` | `superClaim.submitedBy`, `claimDetailsUpdated` |
| Server data that is not part of the process but is shared between steps or survives tab switches | A root `@Service()` "data service" with signals | `AmbulatoryDataService.queryPoliciesMetaData` |
| Reference lists | Lookups ([§9](#9-lookups)) | HMO list, claim applicant list |
| Pure UI state (expanded/collapsed, "show all events" toggle) | Signals in the component | `showFullList = signal(false)` |

Do not put UI-only state into the process: it would be sent to the server and change the request bodies.

---

## 9. Lookups

A **lookup** is reference data a step needs (lists for dropdowns, translation tables, combo-list responses). Lookups are declared once in the config and loaded by key, on demand, into a shared cache ([lookups.service.ts](../projects/infra/src/lib/services/lookups/lookups.service.ts)). See also [documentation/lookups.md](../documentation/lookups.md).

### 9.1 Declaring

```ts
lookups: {
  vacationTypes: {
    default: [],                                           // value until loaded (and the type hint)
    getter: () => inject(FakeService).getVacationTypes(),  // may return a value or a Promise
  },
  days: {
    default: [],
    getter: (process) => inject(FakeService).getDays(process),  // receives the current process
  },
}
```

- `getter` runs in the root injection context, so `inject()` works in it (before any `await`).
- `getter` receives the process **as it is in the store when the lookup starts loading**.
- The lookup's type is inferred from `getter` (and from `default`, cast it when it is an empty object: `default: {} as ImsApiModels.HealthClaimDetailsComboListOutput`).

### 9.2 Requiring lookups for a step

```ts
SCHEDULE: {
  label: 'לוח זמנים',
  requiredLookups: ['vacationTypes', 'days', { key: 'culturalActivities', timing: 'afterEnter' }],
},
```

- Plain keys load **before** `onEnter`. Use them when the hook or the component needs the data.
- `afterEnter` keys load **after** `onEnter`, so their getter sees the process that `onEnter` returned. Use them when the lookup depends on data the hook created.

### 9.3 Reading lookups

| Function | Returns | Use it |
|---|---|---|
| `this.injectActiveLookups()` | object of `Signal<T>` | In a step component. Contains every lookup the step requires. |
| `fakes.injectLookups<P>()` | object of `Signal<T>` | At the top of a hook, or in a service. Contains every lookup of the active process, without importing its config. |
| `getLookup(config, key)` | `Signal<T>` | When you have a specific config. Triggers loading if needed. |
| `ensureLookups(config, keys)` | `Signal<boolean>` | When you want a "ready" flag. Triggers loading. |
| `awaitLookups(config, keys)` | `Promise<void>` | In code without a config entry (reusable components). Rejects if a lookup fails. |

All of them call `inject()`, so they need an injection context.

```ts
export class HolidayEntry extends processStep<FakeModels.AnyHolidayProcess, 'ENTER'>() {
  readonly lookups = this.injectActiveLookups();
  // this.lookups.holidayActivities: Signal<readonly HolidayActivityLookup[]>
}
```

In the two lookup objects, accessing a property triggers loading, like calling `getLookup`. Creating the object, `Object.keys` and `in` do not. `Object.values`, `Object.entries` and spreading access every property, so they load everything.

### 9.4 Caching semantics (read carefully)

- **One cache per application, keyed by the lookup key only.** The first call for a key creates a `resource`; every later call, from any config, gets the same one. With builder configs it does not matter whether you pass `ambulatoryConfig` or `ambulatoryContConfig`.
- **Loaded once, never refreshed.** A loaded lookup keeps its value for the life of the page. ❌ There is no refresh or "reload on every entry" option.
- **The default value is returned until loading finishes.** The step component is created **before** its required lookups finish loading (see [§8.1](#81-the-sequence)), so the component sees the default first. Write components that render correctly with the default (`lookup().hmoCodeValueList ?? []`).
- A failed lookup leaves the resource in `error`; `awaitLookups` rejects, and the step entry fails silently ([§8.2](#82-writing-a-hook) rule 5).

> **Rule.** If the legacy app calls an endpoint on **every** entry to the step, a lookup is the wrong tool, because the infra calls it only once. Call it from the step's `onEnter` hook (store the result in a data service), or extend the lookup service with a refresh option. See [§18.3](#183-server-calls-must-match).

---

## 10. The page shell and page components

### 10.1 `<ims-shell>`

[shell.html](../projects/infra/src/lib/components/page/shell/shell.html):

```html
<ims-busy [if]="processStore.isBusy()"/>
<ng-content select="ims-top-bar"></ng-content>
<ng-content select="ims-insured-header"></ng-content>
<div class="main-area">
  <lib-tabs class="steps-tabs" [selectedId]="stepVms.selectedStepName" (selectedIdChange)="processStore.selectStep($event)">
    @for (tab of stepVms.steps; track tab.name) {
      <lib-tab [tabId]="tab.name" [disabled]="!tab.isEnabled">
        <ng-template libTabLabel>{{ tab.label }}</ng-template>
        <ng-container *libTabContent><ng-container *ngComponentOutlet="tab.component" /></ng-container>
      </lib-tab>
    }
  </lib-tabs>
  <lib-tabs class="info-tabs" secondary …> … same for infos, calling selectInfo … </lib-tabs>
</div>
```

What this means for you:

- **Step components get no inputs.** They are created with `ngComponentOutlet`. Read everything from the store.
- **Only the active tab's component exists.** Switching tabs **destroys** the previous step component (the tabs do not preserve content). Component signals are lost; the process in the store is not. Re-entering creates a fresh component.
- **Navigation is state, not routes.** There is no Angular router involvement (`app.routes.ts` is empty). Change the step with `processStore.selectStep(name)`.
- The page is RTL (`<html lang="he" dir="rtl">`), so the first `lib-tabs` (steps) is on the right.
- **`isReadonly` is not applied for you.** The shell disables tabs, but it does not make a read-only step's controls read-only. Each step does that itself ([§11.4](#114-respecting-read-only)).

> ⚠️ `shell.scss` styles `.step-tabs` while the template uses `class="steps-tabs"`, so the intended 70% / 30% split does not apply.

### 10.2 Other page components

| Component | Selector | Status |
|---|---|---|
| `Shell` | `ims-shell` | ✅ |
| `Busy` | `ims-busy` | ✅ Overlay spinner. Inputs: `[if]` (boolean), `label` (default `'טוען...'`). It is `position: absolute`, so it covers its nearest positioned ancestor. You can use it inside a step for local waits. |
| `TopBar` | `ims-top-bar` | ⚠️ Placeholder ("כותרת עליונה"). |
| `InsuredHeader` | `ims-insured-header` | ⚠️ Placeholder ("רשימת השדות"). |
| `DefaultStep` | `lib-default-step` | ✅ Debug view used when a step/info has no component. |
| `TabsComponent`, `TabComponent`, `TabLabelDirective`, `TabContentDirective` | `lib-tabs`, `lib-tab`, `[libTabLabel]`, `[libTabContent]` | ✅ Reusable for sub-tabs inside a step. Add the `secondary` attribute for the info style. |

Import groups: `PageComponents` (Shell, TopBar, InsuredHeader, Busy), `Widgets` (the four tab pieces), `Shared` (`CommonModule`).

---

## 11. Writing a step component

### 11.1 The minimum

```ts
@Component({
  selector: 'app-documents-step',
  templateUrl: './documents-step.component.html',
  styleUrl: './documents-step.component.scss',
})
export class DocumentsStepComponent extends processStep<ImsModels.AnyAmbulatoryProcess, 'DOCUMENTS_INTEGRITY'>() {}
```

Attach it in the config: `withComponents({ DOCUMENTS_INTEGRITY: DocumentsStepComponent })`. That is all the shell needs.

`processStep<P, S>()` takes the process types the component supports and **one** step name, which every one of those types must declare. It provides these members. Call them in field initializers or in the constructor:

| Member | Result |
|---|---|
| `injectActiveProcess()` | `Signal<P>`, never null. Follows every store update. |
| `injectActiveProcessStore()` | The process store, typed for `P` and for its step names. |
| `injectActiveConfig()` | The active config object, typed as a union of the configs of `P`. |
| `injectProcessType()` | The active process type. A constant, not a signal. |
| `injectActiveLookups()` | One signal per lookup the active step requires. |
| `injectActiveContext()` | All of the above in one object that can be narrowed by `processType`. |
| `imsForm(schema?)` | The form over the process ([§12.1](#121-imsform-a-form-over-the-whole-process)), typed for `P`. |

They throw if there is no active process or config.

**Components shared by several process types** can read the lookups that every type requires directly. Such a lookup must have the same value type in all of them; otherwise `processStep` does not compile. Reach the rest by narrowing:

```ts
if ('betaLimit' in this.lookups) {
  this.lookups.betaLimit();              // required by only some of the process types
}

const context = this.context;            // = this.injectActiveContext()
if (context.processType === 'holiday') {
  // context.process, .store, .config and .lookups are all typed for the holiday process
}
```

Checking a separately injected `processType` does not narrow a separately injected `lookups`; use the context for that.

A component that is not registered in a config, such as a child of a step component, can also extend `processStep`. It then gets the lookups of the selected step.

Folder convention (ims-app):

```
processes/claims/health/ambulatory/
  config.ts
  steps/claim-details-step/claim-details-step.component.{ts,html,scss}
  infos/…
  services/api-service.ts           // AmbulatoryApiService: one method per endpoint
  services/ambulatory-lookups.ts    // lookup getter functions
  services/process-management.ts    // onEnter hooks
  services/data.service.ts          // non-process shared state
```

### 11.2 Reading the process

A step component uses `this.injectActiveProcess()`. Any other component injects the store:

```ts
export class ClaimSummaryComponent {
  readonly #store = injectProcessStore<ImsModels.AnyAmbulatoryProcess>();

  readonly operativeClaim = computed(() => this.#store.process().superClaim.operativeClaims[0]);
  readonly isCont = computed(() => this.#store.process().processType === 'AMBULATORY_HEALTH_CLAIM_CONT');
  readonly isFinalDecisionExists = computed(() =>
    this.operativeClaim().claimLines.some(l => l.claimLineTypeID !== 4 && l.claimApprovalType?.code === 2));
}
```

Everything derived is a `computed`. It updates automatically when a form edit, a hook or a server response changes the process.

### 11.3 Changing the process outside a form

```ts
import { mutate } from '@common/utils';

clearEarlyClaimLineDates(eventDate: number) {
  const next = mutate(this.#store.process(), draft => {
    for (const line of draft.superClaim.operativeClaims[0].claimLines) {
      if (line.serviceDateC !== null && line.serviceDateC < eventDate) line.serviceDateC = null;
      // … the same for serviceDate and invoiceDate once they exist in the model
    }
  });
  this.#store.updateProcess(next);
}
```

(`serviceDateC` must first be typed `number | null` for this to compile; see the model alignment note in [§4.2](#42-the-real-models-ims-models).)

### 11.4 Respecting read-only

The step's read-only flag is in the steps view model. Apply it to the whole form with one rule on the root path; Signal Forms propagates `readonly` to every child field:

```ts
readonly #store = injectProcessStore<ImsModels.AnyAmbulatoryProcess>();
readonly isReadonly = computed(() => this.#store.stepsVm().selectedStep?.isReadonly ?? false);

readonly processForm = imsForm<ImsModels.AnyAmbulatoryProcess>((path) => {
  readonly(path, { when: () => this.isReadonly() });
  // … field rules
});
```

The infra controls render `readonly` as the native `readOnly` attribute (text, number, date, text area) or as `disabled` (select, checkbox). Read-only and hidden fields do not take part in validation.

### 11.5 Local async work with `mutation()`

For server calls started by the user inside a step (a button, a field change), use the infra's `mutation()` helper ([mutations.ts](../projects/infra/src/lib/utils/mutations.ts)). It wraps a promise-returning operation and gives you `isPending()`, `status()`, `error()`, and it queues calls (concat semantics):

```ts
readonly #api = inject(AmbulatoryApiService);
readonly #store = injectProcessStore<ImsModels.AnyAmbulatoryProcess>();

readonly loadEvents = mutation({
  operation: (date: number) => this.#api.getMedicalEventList(/* … */ date),   // returns a Promise
  onSuccess: (res) => this.eventList.set(res.list),
  onError: (err) => console.error(err),
});
```

```html
<ims-busy [if]="loadEvents.isPending()" label="אנא המתן בעת הבאת האירועים הרלוונטיים..." />
```

`mutation()` must be created in an injection context (a field initializer). Calling it returns a promise of `{ status: 'success' | 'error' | 'aborted', … }`; it never throws. (`getMedicalEventList` does not exist on `AmbulatoryApiService` yet; add it the same way as the existing methods, [§14](#14-talking-to-the-server-ims-app-conventions).)

---

## 12. Forms

Forms are built with Angular **Signal Forms** on top of the process in the store. Background: [documentation/forms.md](../documentation/forms.md).

### 12.1 `imsForm()`: a form over the whole process

[ims-form.ts](../projects/infra/src/lib/forms/ims-form.ts):

```ts
export function imsForm<P extends Model.BaseProcess>(schema?: SchemaOrSchemaFn<P>) {
  const processStore = injectProcessStore<P>();
  const writeable = linkedSignal(processStore.process, {
    set: (value) => processStore.updateProcess(value),   // every form write → store
  });
  return schema ? form(writeable, schema) : form(writeable);
}
```

How the data flows:

```
 ProcessStore.process ──(linkedSignal source)──► form model ──► [formField] controls
        ▲                                                              │ user types
        └──────── updateProcess(newProcess) ◄── linkedSignal.set ◄─────┘
```

- The form **does not own a copy**. Each keystroke produces a new immutable process (Signal Forms copies the path it changes) and publishes it with `updateProcess`.
- Any change from elsewhere (a hook, a server response, `updateProcess` in your code) shows up in the form immediately.
- `imsForm` needs an injection context: create it in a field initializer. In a step component use `this.imsForm(…)`, which already knows `P`.
- The result is a `FieldTree<P>`: `processForm.superClaim.submitedBy` is a field; calling it, `processForm.superClaim.submitedBy()`, gives its state (`value()`, `valid()`, `invalid()`, `errors()`, `touched()`, `hidden()`, `readonly()`, `disabled()`, `markAsTouched()`). Array items are indexed: `processForm.superClaim.operativeClaims[0].hmoID`.

The holiday example, the reference implementation ([holiday-entry.ts](../projects/process-app/src/app/processes/holiday/components/holiday-entry/holiday-entry.ts), [holiday-entry.html](../projects/process-app/src/app/processes/holiday/components/holiday-entry/holiday-entry.html)):

```ts
@Component({
  selector: 'app-holiday-entry',
  imports: [FormRoot, FormField, Checkbox, DateInput, FieldWrapper, NumberInput, Select, TextArea, TextInput],
  templateUrl: './holiday-entry.html',
})
export class HolidayEntry extends processStep<FakeModels.AnyHolidayProcess, 'ENTER'>() {
  readonly lookups = this.injectActiveLookups();
  readonly processForm = this.imsForm((path) => {
    withOptions(path.vacationType, this.lookups.vacationTypes);
    withOptions(path.preferredActivity,
      (ctx) => activitiesOfType(this.lookups.holidayActivities(), ctx.valueOf(path.vacationType)),  // cascading
      codeValueOptions);
    withOptions(path.accommodationType, this.lookups.accommodationTypes, codeValueOptions);
    withOptions(path.transportType, this.lookups.transportTypes, codeValueOptions);
  });
}
```

```html
<form [formRoot]="processForm">
  <ims-field-wrapper label="סוג חופשה">
    <ims-select [formField]="processForm.vacationType" />
  </ims-field-wrapper>
  <ims-field-wrapper label="פעילות מועדפת">
    <ims-select [formField]="processForm.preferredActivity" emptyLabel="בחרו אפשרות" />
  </ims-field-wrapper>
  <ims-field-wrapper label="מועד אחרון להזמנה">
    <ims-date-input [formField]="processForm.bookingDeadline" />
  </ims-field-wrapper>
  <ims-field-wrapper label="תאריכים גמישים" [inline]="true">
    <ims-checkbox [formField]="processForm.datesFlexible" />
  </ims-field-wrapper>
</form>
```

Import `FormRoot` and `FormField` from `@angular/forms/signals`, and the controls from `@infra`.

### 12.2 The controls

[forms/controls/](../projects/infra/src/lib/forms/controls). All extend `ControlBase` (inputs `disabled`, `readonly`, `required`, `invalid`, `name`; output `touch`), which `[formField]` binds automatically.

| Control | Selector | Field value type | Notes |
|---|---|---|---|
| `TextInput` | `ims-text-input` | `string` | Empty is `''`. |
| `TextArea` | `ims-text-area` | `string` | Input `rows` (default 4). |
| `NumberInput` | `ims-number-input` | `number \| null` | Empty is `null`. Inputs `step`, `min`, `max`. Bad input gives a `parse` error. |
| `DateInput` | `ims-date-input` | `number \| null` (epoch ms) | ⚠️ Native `<input type="date">`. The stored value is **UTC midnight** of the picked day; display uses the browser's date format. |
| `Checkbox` | `ims-checkbox` | `boolean` | `readonly` renders as disabled. |
| `Select<T>` | `ims-select` | any `T \| null` | Options come from the field schema ([§12.4](#124-options-for-selects)). Input `emptyLabel` (string): adds an empty first option that sets `null`. |
| `FieldWrapper` | `ims-field-wrapper` | — | `<label>` with text `label` above the control; `[inline]="true"` puts it beside the control (for checkboxes). |

> ⚠️ **No control shows error messages**, and `FieldWrapper` does not either. Controls only set `aria-invalid="true"`. To show errors, render them yourself (see [§12.6](#126-showing-errors)).

> ❌ **Not available yet:** radio group / boolean "כן / לא" selector, autocomplete, multi-select, table and form-array layouts, expander / collapsible section, modal dialog, tooltip, button, layout rows/columns (planned in [documentation/forms.md](../documentation/forms.md)). See [§12.8](#128-building-a-new-control) for how to add a control.

### 12.3 Schema rules (behaviour without subscriptions)

A schema function receives `path` (a typed path tree of the process) and declares rules. These replace the legacy `valueChanges` subscriptions for validation and enable/disable logic.

```ts
import { applyEach, applyWhen, disabled, hidden, readonly, required, validate, requiredError } from '@angular/forms/signals';

readonly processForm = imsForm<ImsModels.AnyAmbulatoryProcess>((path) => {
  applyEach(path.superClaim.operativeClaims, (oc) => {           // rules for every array item
    hidden(oc.reasonForOpenClaim, {
      when: (ctx) => ctx.valueOf(path.processType) !== 'AMBULATORY_HEALTH_CLAIM_CONT',
    });
    required(oc.reasonForOpenClaim, { message: 'שדה חובה' });   // hidden fields are not validated
    disabled(oc.agentNotification);                              // always disabled
  });

  required(path.superClaim.submitedBy, { message: 'שדה חובה' });

  readonly(path.superClaim.medicalEventDate, {
    when: (ctx) => ctx.valueOf(path.superClaim.operativeClaims)[0]?.claimLines
      ?.some(l => l.claimLineTypeID !== 4 && l.claimApprovalType?.code === 2) ?? false,
  });
});
```

| Rule | Use |
|---|---|
| `required(path, { message?, when? })` | Mandatory field. |
| `hidden(path, { when })` | Field is hidden: no validation, no touched/dirty. Guard it in the template with `@if (!field().hidden())`. |
| `disabled(path, { when? })` / `readonly(path, { when? })` | Not editable. Both propagate to child fields. |
| `validate(path, ctx => error \| null)` | Custom synchronous rule. |
| `validateTree(path, ctx => errors)` | One rule that sets errors on several fields (see `validateDateRange`). |
| `validateAsync(path, { params, factory, onSuccess, onError, debounce?, when? })` | Server-side validation (see `validateBankAccountNumber`). |
| `applyEach(arrayPath, itemSchema)` | Rules for every array element. |
| `applyWhen(path, condition, schema)` | Apply a whole sub-schema conditionally. |
| `debounce(path, ms \| 'blur')` | Delay model updates. |

Inside a rule, `ctx.value()` is the field's value and `ctx.valueOf(otherPath)` reads another field reactively. Rules are reactive: they re-evaluate when anything they read changes.

> ⚠️ **`required` treats `false` as empty.** Signal Forms' `required` fails for `null`, `undefined`, `''`, `NaN` **and `false`**. It accepts `0`. So `required(path.superClaim.sendSMSFlag)` rejects "לא". For "a boolean must be chosen" (`null` is invalid, `false` is valid), write:
>
> ```ts
> validate(path.superClaim.sendSMSFlag, (ctx) =>
>   ctx.value() === null || ctx.value() === undefined ? requiredError({ message: 'שדה חובה' }) : null);
> ```
>
> Use `required` on a boolean only when the value must be `true` (for example "אני מאשר/ת שביצעתי אימות נתוני התקשרות").

> ⚠️ Angular's `maxDate`/`minDate` work with `Date` values only. Our dates are numbers, so write a `validate` rule (for example `ctx.value() !== null && ctx.value()! > endOfToday ? { kind: 'maxDate', message } : null`).

### 12.4 Options for selects

A select's options are **field metadata**, declared in the schema with `withOptions` or `withLookupOptions` ([with-options.ts](../projects/infra/src/lib/forms/schema/with-options.ts)). A select without an options rule has no options.

**`withOptions(path, source, mapping?)`**: `source` is an array, a signal, or a reactive `LogicFn` (`ctx => items`).

In a step component, pass a lookup signal: `withOptions(path.vacationType, this.lookups.vacationTypes)`. For a lookup that is an object containing lists (like `claimDetailsCodeValue`), use a function:

```ts
readonly lookups = this.injectActiveLookups();

withOptions(path.superClaim.submitedBy,
  () => [...(this.lookups.claimDetailsCodeValue().claimApplicantCodeValueList ?? [])].sort((a, b) => a.code - b.code),
  codeValueCodeOptions);
```

**`withLookupOptions(path, config, lookupKey, mapping?)`**: reads a lookup **whose value is an array** from a specific config. It ties the component to that config, so do not use it in shared components.

**Mappings** decide what the field stores, what the user sees, and how a stored value is matched to an option:

| Mapping | Field stores | Label | Key |
|---|---|---|---|
| *(none)* | items must already be `{ value, label }` | `label` | strings/numbers by value, `CodeValue` by `code` |
| `codeValueOptions` | the whole `{code, value}` object | `value` | `code` |
| `codeValueCodeOptions` | the numeric `code` | `value` | the code |
| `createOptionMapping({ value, label, key })` | whatever `value` returns | `label` | `key` |

```ts
withOptions(path.accommodationType, this.lookups.accommodationTypes, codeValueOptions);     // stores object
withOptions(path.accommodationCode, this.lookups.accommodationTypes, codeValueCodeOptions); // stores number

const customerOptions = createOptionMapping({
  value: (c: Customer) => c,
  label: (c) => c.name,
  key: (c) => c.id,
});
```

Behaviour of `ims-select`:

- It stores **exactly** the mapped value, with its type (a `number` stays a number).
- `emptyLabel="…"` (or `emptyLabel=""` for a blank option) adds a first option that stores `null`. Without it, a `null` value shows an empty hidden placeholder.
- A stored value that is not in the options stays selected and is shown as an extra disabled option (its string, its `.value`, or its key) until the user picks a listed option.
- Picking the option that already matches the stored key does not replace the stored value.
- ⚠️ **Duplicate keys throw** (`Duplicate option key: …`). If a server list can contain the same code twice, de-duplicate it before passing it in.

### 12.5 Validators shipped with the infra

[validators/](../projects/infra/src/lib/validators). Each is a schema function; call it inside your schema.

| Function | Error `kind` | Checks |
|---|---|---|
| `identityNumberValidator(path, when?)` | `identity-number-invalid` | Israeli ID check digit. |
| `requiredCodeValueFields(path)` | `code-required` | A `CodeValue` has a non-zero code. |
| `validateBankAccountNumber(path, when?)` | `bankAccountInvalid` / `Failed` / `NotFound` / `RequestFailed` | Sync range check plus a debounced async check. ⚠️ The server call is stubbed. |
| `validateMaxCurrency(path, max, message?)` | `maxCurrency` | Amount ≤ max (2 decimals). |
| `validateGreaterThanZero(path, message?)` | `greaterThanZero` | > 0. |
| `validateNotZero(path, message?)` | `notZero` | ≠ 0. |
| `validateDateRange(objectPath, { startKey, endKey, … })` | `endDateBeforeStartDate`, `startDateAfterEndDate` | start ≤ end (by day), error on both fields. |
| `validateMaxTotal(field, list, select, max, options?)` | `maxTotal` | Sum over a list ≤ max. |

Usage is in [holiday-request.ts](../projects/process-app/src/app/processes/holiday/components/holiday-request/holiday-request.ts).

### 12.6 Showing errors

Not built in yet. The pattern used in the demo:

```html
@let field = processForm.superClaim.submitedBy;
<ims-select [formField]="field" emptyLabel="" />
@if (field().touched() && field().invalid()) {
  @for (err of field().errors(); track err.kind) {
    <div class="error">{{ err.message }}</div>
  }
}
```

The legacy UI shows a red border and puts the messages in the `title` tooltip. You can do that with CSS on `[aria-invalid='true']` plus `[attr.title]` on a wrapper. A shared error-display component would belong in `infra/forms`.

Whole-form state: `processForm().invalid()` is true if any visible, editable field is invalid. That is the equivalent of the legacy `form.invalid` used to disable "המשך".

### 12.7 Reacting to a field change

The planned infra feature for this ("field writeback" rules: when field X changes, update Y) is described in [documentation/forms.md](../documentation/forms.md) but ❌ **not implemented**. Until it exists, use one of these:

**A. Synchronous derived values: do not store them.** If Y can always be computed from X, use a `computed` instead of writing Y.

**B. Side effects on change (API calls, clearing other fields, setting flags).** Watch the field value and compare with the previous value:

```ts
import { toObservable, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { pairwise } from 'rxjs';

constructor() {
  const eventDate = computed(() => this.processForm.superClaim.medicalEventDate().value());
  toObservable(eventDate)
    .pipe(pairwise(), takeUntilDestroyed())
    .subscribe(([previous, current]) => {
      if (previous !== current) this.onEventDateChanged(current);
    });
}
```

Things to know about this pattern:

- It fires **for every change of the value**, including changes that come from a server response or a hook, not only user typing. If you need "user changes only", set a flag around programmatic updates or compare against the value you last received from the server.
- It is attached to the component, so it is re-armed every time the step is entered and stops when the user leaves the tab.
- In the handler, build the next process with `mutate` from `this.#store.process()` (the latest value), then `updateProcess`.

### 12.8 Building a new control

A new **shared** control belongs in [infra/src/lib/forms/controls/](../projects/infra/src/lib/forms/controls) next to the existing ones, so it can extend `ControlBase` (which is not exported from `@infra`) and be exported from `controls/index.ts`. A control is a component that implements `FormValueControl<T>` (a `value` model) or `FormCheckboxControl` (a `checked` model). `[formField]` then binds the value and the state inputs for you.

Example: the boolean "כן / לא" radio pair that the claim-details spec needs for שליחת SMS:

```ts
// infra/src/lib/forms/controls/boolean-radio/boolean-radio.ts
import { Component, input, model } from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';
import { ControlBase } from '../control-base';

@Component({
  selector: 'ims-boolean-radio',
  template: `
    <div #control role="radiogroup" tabindex="-1"
         [attr.aria-invalid]="invalid()" [attr.aria-required]="required()">
      <label>
        <input type="radio" [name]="name()" [checked]="value() === true"
               [disabled]="disabled() || readonly()" (change)="value.set(true)" (blur)="touch.emit()" />
        {{ trueLabel() }}
      </label>
      <label>
        <input type="radio" [name]="name()" [checked]="value() === false"
               [disabled]="disabled() || readonly()" (change)="value.set(false)" (blur)="touch.emit()" />
        {{ falseLabel() }}
      </label>
    </div>`,
  styleUrl: './boolean-radio.scss',
})
export class BooleanRadio extends ControlBase implements FormValueControl<boolean | null> {
  readonly value = model<boolean | null>(null);
  readonly trueLabel = input('כן');
  readonly falseLabel = input('לא');
}
```

Checklist for a new control:

1. Extend `ControlBase`; put `#control` on the element that should receive focus (`ControlBase.focus()` uses it).
2. Declare `value = model<T>()` (or `checked = model(false)`). Write it only from user events.
3. Respect `disabled()`, `readonly()`, `required()`, `invalid()`; emit `touch` on blur.
4. For values that need parsing (text → number/date), use `transformedValue` like `NumberInput` and `DateInput`, returning `{ error: { kind: 'parse' } }` for bad input.
5. If the control has its own validity (an autocomplete with "not in list"), report it through the field: either a schema rule the consumer adds, or a parse error from `transformedValue`.
6. Export it from `controls/index.ts`.

---

## 13. Immutable updates

The process is deeply nested (process → superClaim → operativeClaims[0] → claimLines[i] → …). The team decision, explained in [documentation/immutables.md](../documentation/immutables.md), is **Immer for deep changes** and plain spreads for shallow ones.

**`mutate` (Immer)**: write ordinary assignments on a draft; you get a new object with structural sharing.

```ts
const next = mutate(process, draft => {
  draft.claimDetailsUpdated = true;
  draft.superClaim.operativeClaims[0].ruleEngineFlag = false;
});
```

**Helpers from `@common/utils`**: shallow merges with predicates, handy for "update the items that match":

```ts
// ims-app/processes/claims/health/shared/services/health-process-management.ts
return {
  ...process,
  policies: updateMany(process.policies, policy => ({
    coverages: updateManyIf(policy.coverages,
      cov => cov.policyID === oc.policyId && cov.rate.code === oc.rateId,
      { selected: true }),
  })),
};
```

| Helper | Signature (simplified) |
|---|---|
| `update(obj, partial \| fn)` | `{...obj, ...patch}` |
| `updateIf(obj, pred, patch, elsePatch?)` | conditional `update` |
| `updateMany(arr, patch \| (item, i) => patch)` | every item |
| `updateManyIf(arr, pred, patch, elsePatch?)` | matching items |
| `updateAt(arr, index, patch)` | one item |
| `reduceObject(...updaters)` / `reduceArray(...updaters)` | compose updaters |

> **Rules**
> 1. Never assign to the store's process or to anything reachable from it. Immer freezes what it produces, so a stray assignment can throw at runtime.
> 2. Mutate only inside a `mutate` recipe; keep recipes synchronous; do not keep the draft after the recipe.
> 3. Batch related changes into one `mutate` and one `updateProcess`.
> 4. Do the async work first, then apply its result to the **latest** process (`store.process()`), not to a copy you captured before the `await`.

---

## 14. Talking to the server (ims-app conventions)

The infra has no HTTP layer; the app provides it.

### 14.1 The core: `ApiService.httpCall`

[ims-app/services/api.service.ts](../projects/ims-app/src/app/services/api.service.ts):

```ts
async httpCall<TInput, TOutput extends ImsApiModels.BaseOutput>(url: string, payload: TInput): Promise<TOutput>
```

- Sends `POST url` with the JSON payload and the headers `X-ACCESS-TOKEN` and `X-USER-PROFILE` (from `AuthStoreService`).
- ⚠️ On `resultCode -99` or a validation code it currently shows a browser `alert` and **still returns the response**. The legacy app shows a system-error modal and throws ([test plan F-18](claim-details-spec/claim-details-test-plan.md#2-findings-that-correct-or-extend-the-spec)). Error modals and a messages viewer do not exist yet.

### 14.2 URLs: `APP_STATIC_CONFIG`

All endpoint URLs are built once in [app-static-config.ts](../projects/ims-app/src/app/config/app-static-config.ts) from `public/config/app-server-config.json` and injected with the `APP_STATIC_CONFIG` token:

```ts
readonly #config = inject(APP_STATIC_CONFIG);
const url = this.#config.services_path.ambulatory.endClaimDetailsStep;   // …/ambulatoryFacade/endClaimDetailsStep
const url2 = this.#config.services_path.health.getHeaderCodeValue;       // …/healthFacade/getHeaderCodeValue
```

> ⚠️ Some names exist under more than one facade (`ambulatory.getHeaderCodeValue` points to `ambulatoryFacade`, `health.getHeaderCodeValue` to `healthFacade`). Pick the one the spec names.

### 14.3 Domain API services

One `@Service()` per domain, one method per endpoint, typed input and output ([ambulatory/services/api-service.ts](../projects/ims-app/src/app/processes/claims/health/ambulatory/services/api-service.ts)):

```ts
@Service()
export class AmbulatoryApiService {
  readonly #apiCore = inject(ApiService);
  readonly #appStaticConfig = inject(APP_STATIC_CONFIG);

  async getClaimDetailsCodeValue(process: ImsModels.AnyAmbulatoryProcess) {
    const url = this.#appStaticConfig.services_path.ambulatory.getClaimDetailsCodeValue;
    return this.#apiCore.httpCall<ImsModels.AnyAmbulatoryProcess, ImsApiModels.HealthClaimDetailsComboListOutput>(url, process);
  }
}
```

Existing domain services: `AmbulatoryApiService`, `HealthApiService`, `ClaimsApiService`, `NursingApiService`, `LifeApiService`.

### 14.4 Functions for configs

Configs reference small functions that `inject` the API service and call it, so lookup getters and hooks stay one-liners ([ambulatory-lookups.ts](../projects/ims-app/src/app/processes/claims/health/ambulatory/services/ambulatory-lookups.ts)):

```ts
export async function getClaimDetailsCodeValue(process: ImsModels.AnyAmbulatoryProcess) {
  const api = inject(AmbulatoryApiService);
  return await api.getClaimDetailsCodeValue(process);
}
```

> **Rule: request bodies.** When a payload is "the process", send `store.process()` as it is at that moment. Because every edit goes through the store, that is exactly "the full process object as it is in client memory, after all edits". Do not add UI-only fields to it, and keep value types identical to the legacy app (`1` ≠ `"1"`).

---

## 15. Styling

- Global styles: each app's `styles.scss` does `@use 'core'; @include core.go();` ([_core.scss](../projects/infra/src/lib/styles/_core.scss)). Both apps add `projects/infra/src/lib/styles` to `stylePreprocessorOptions.includePaths`, so `@use 'core'` and `@use 'tokens'` resolve.
- `core.go()` resets margins/box-sizing, sets the font, makes `body` a flex column and defines the **design tokens** as CSS custom properties on `:root` ([_tokens.scss](../projects/infra/src/lib/styles/_tokens.scss)):
  - ramps `--n-*` (neutral), `--p-*` (primary dark blue), `--t-*` (tertiary blue), `--a-*` (accent light blue), `--s-*` (success), from `050` (lightest) to `950`;
  - `--color-surface-dark`.
- Components use `var(--p-500)` and so on. The tabs expose their own variables (`--lib-tabs-active-background`, `--lib-tabs-active-text`, `--lib-tabs-border`, `--lib-tabs-content-border-top`, …) so an app can restyle them without touching the infra.
- The page is RTL. Use logical properties (`inset-inline-start`, `margin-inline`, `padding-inline-end`) rather than left/right.
- Component style budgets: 4 kB warning, 8 kB error per component in production builds.

> ⚠️ The legacy screens use exact colours (`#00005F`, `#2C7CFF`, `#D0E2FF`, …) that are not in the token set, and the infra tabs have different metrics (38px high, 12px font) from the legacy tabs (30px, 15px bold). Matching the legacy look means adding tokens or overriding the tab variables at app level. Decide which, and do it once, not per component.

---

## 16. Recipes

### 16.1 Add a new process type

1. **Model.** Add the interface(s) in `ims-models` (extend the right base, fix the type key, add `'@class'`, all fields readonly and nullable where the server sends `null`). Add it to the unions in [exported-types.ts](../projects/ims-models/models/exported-types.ts) so it is part of `ImsModels.AnyProcess`.
2. **API service.** Add a domain `@Service()` with one method per endpoint.
3. **Lookup getters and hooks.** Write them as functions in `services/*-lookups.ts` and `services/process-management.ts`.
4. **Config.** Write the definition with `defineProcess<P>()((processType) => ({…}))`, attach the components with `withComponents`, and export a config per process type ([§6.1](#61-creating-a-config)). Add `typeof` the definition to the app's definitions map.
5. **Registry.** Add `TYPE: () => import('./processes/…/config').then(m => m.typeConfig)` to `withConfigs` in [app.config.ts](../projects/ims-app/src/app/app.config.ts).
6. **Run** with a login URL for that process. Steps without a component show the `DefaultStep` debug view, which is useful to check enable/read-only rules before any UI exists.

### 16.2 Add a step

1. Add `SERVER_STEP_NAME: { label, requiredLookups?, onEnter?, overrideIsEnabled?, overrideReadonly? }` at the right position in `steps`.
2. Create the component under `steps/<name>/`, extending `processStep<P, 'SERVER_STEP_NAME'>()`.
3. Attach it: `withComponents({ SERVER_STEP_NAME: MyStepComponent })`.
4. Read the process with `this.injectActiveProcess()`, edit through `this.imsForm`, apply read-only ([§11.4](#114-respecting-read-only)).

### 16.3 Add a lookup

1. Add `key: { default, getter }` under `lookups` in the config.
2. List it in the step's `requiredLookups` (choose `afterEnter` if it depends on `onEnter`).
3. Read it with `this.injectActiveLookups().key` in the step component, or `ims.injectLookups<P>().key` in a hook.

### 16.4 Add an info tab

1. Create the component. Shared ones live in [processes/shared/info/tabs/](../projects/ims-app/src/app/processes/shared/info/tabs) and are exported through `@info-tabs`.
2. Add `{ id, label, component, overrideIsVisible?, overrideIsEnabled? }` to `infos`.

---

## 17. What the infrastructure does not contain yet

This is the list to check before you assume something exists. "Interim" is the recommended approach until the infra provides the feature.

| # | Missing piece | Where it is needed | Interim approach |
|---|---|---|---|
| G-01 | **Step completion.** `onComplete` and `OnCompleteResult` / `ContinueAction` (`'NEXT' \| 'HOME' \| 'NEXT&HOME' \| 'PREVIOUS&HOME' \| 'STAY' \| 'LETTERS'`) are declared in [config.model.ts](../projects/infra/src/lib/services/configuration/config.model.ts), but the store never calls `onComplete` and has no `completeStep` method ([todo.md](../todo.md), "Scenario 2"). | Every "המשך" button | Implement completion in the step component ([§17.1](#171-interim-step-completion)). Better: add `completeStep` to the store ([§17.2](#172-proposed-store-extension-completestep)). |
| G-02 | **Exit-step hook.** Nothing runs when the user leaves a step. | Legacy sends `createScreenControlPage` when leaving a step ([test plan F-17](claim-details-spec/claim-details-test-plan.md#2-findings-that-correct-or-extend-the-spec)). | Add an `onExit` hook to `ProcessStep` and call it at the start of `_onEnterStep` for `originalStep`. |
| G-03 | **Messages viewer** (toolbar messages, add/remove/clear by id, levels, `refId` prefix, de-duplication). | Completion errors, header alerts, message 129, … | A root `MessagesService` with a `signal<Message[]>` and a toolbar component reading it. |
| G-04 | **Modal dialogs** (info, warning, error, custom component dialogs). | Warning on invalid form, close-claim modal, contact-person modal, risk-model dialog. | `@angular/cdk` (22.1.7) is in `node_modules` as a dependency of `@angular/aria` but is **not** a declared dependency. Decide between adding `@angular/cdk/dialog` and a small in-house dialog service. |
| G-05 | **Bottom toolbar** (`ims-tool-bar`), real **top bar** and **insured header**. | Every page | `TopBar` and `InsuredHeader` are placeholders. Build them as app or infra components that read the stores. |
| G-06 | **Controls**: boolean radio, autocomplete, multi-select, date picker with `DD/MM/YYYY` and a Hebrew calendar. | Claim details B6, B7, B8 | Build in `infra/forms/controls` ([§12.8](#128-building-a-new-control)). `@angular/aria/combobox` and `listbox` are available for the autocomplete. |
| G-07 | **Layout components**: label/control rows and columns, table for arrays, expander rows, collapsible section. | Claim details form, contact persons | Plain HTML/CSS in the step for now. `@angular/aria/accordion` and `grid` are available. |
| G-08 | **Error display** for fields. | Every form | Template pattern in [§12.6](#126-showing-errors). |
| G-09 | **Field writeback rules** ("when X changes, update Y", sync and async). | Event date change, change tracking | [§12.7](#127-reacting-to-a-field-change). |
| G-10 | **Read-only propagation** from `StepVm.isReadonly` to the form. | Every step | One `readonly(path, { when })` rule ([§11.4](#114-respecting-read-only)). |
| G-11 | **Lookup refresh** (reload on every step entry, invalidate). | Endpoints the legacy app calls on every entry | Call from `onEnter`, keep the result in a data service. |
| G-12 | **Error handling and display** for hooks, lookups and server failures. | Everywhere | Handle inside the hook or component; until G-03/G-04 exist, there is nowhere standard to show it. |
| G-13 | **Clearing the global step override** (`enableAllSteps` / `disableAllSteps` cannot be undone). | Browse mode | Add an `unsetAllSteps` method (already in the TODO comment of `steps.helpers.ts`). |
| G-14 | **Step visibility rules in config.** Only the built-in `APPROVAL_AUTHORITY` rule exists. | — | Add `overrideIsVisible` to `ProcessStep` if needed. |
| G-15 | **Tab error indicator** for `invalidTabsList`. | Spec §3 | Extend `StepVm` and the shell's tab label template. |
| G-16 | **A global busy API with a custom label.** `store.isBusy` covers process/step entry only. | Completion spinner `אנא המתן...` | Local `<ims-busy>` driven by a `mutation().isPending()`. |

### 17.1 Interim step completion

Inside the step component (the legacy flow is in [spec §9.4](claim-details-spec/claim-details-spec.md#94-continue-המשך--step-completion)):

```ts
readonly #store = injectProcessStore<ImsModels.AnyAmbulatoryProcess>();
readonly #api = inject(AmbulatoryApiService);

readonly complete = mutation({
  // endClaimDetailsStep is to be added to AmbulatoryApiService (URL: services_path.ambulatory.endClaimDetailsStep)
  operation: () => this.#api.endClaimDetailsStep(this.#store.process()),
});

async onContinue() {
  if (this.processForm().invalid()) { /* warning modal (G-04) */ return; }
  // … client-side checks (applicant ↔ contact person), messages (G-03)
  const result = await this.complete();
  if (result.status !== 'success') return;                 // HTTP failure: system error (G-04)
  const res = result.value;
  if (res.failed) { /* show res.messages (G-03) */ return; }
  this.#store.updateProcess(res.baseProcess);
  await this.#store.selectStep('DOCUMENTS_INTEGRITY');      // runs that step's onEnter
}
```

```html
<ims-busy [if]="complete.isPending()" label="אנא המתן..." />
```

How the next step becomes enabled depends on the `stepName` in the returned `baseProcess` (the index rule, [§6.6](#66-how-the-infra-decides-enabled-read-only-visible-and-selected)). If the server does not advance it, call `setCurrentStep(next)` before `selectStep`. Check this against the baseline traffic.

### 17.2 Proposed store extension: `completeStep`

This matches the design in [todo.md](../todo.md) and the existing types. **It is a proposal, not existing code.**

```ts
// in ProcessStore.withMutations
_onCompleteStep: mutation({
  operation: async () => {
    const step = store.stepsVm().selectedStep;
    const onComplete = step?.onComplete;
    if (!step || !onComplete) return { continue: 'STAY' } as OnCompleteResult;
    return store._runner(() => onComplete(store.process()!));
  },
}),

// in withMethods
completeStep: async () => {
  const result = await store._onCompleteStep();
  if (result.status !== 'success') return;
  const { continue: action, nextStepName } = result.value;
  // pure function: (stepsVm, action, nextStepName) → step to select (or HOME / STAY)
  // then: setCurrentStep if needed, and selectStep(next) → Scenario 1 (enter step)
},
```

With this in place, `onComplete` hooks would call the server, update the process (returning it would require widening `OnCompleteResult` to carry the new process), and decide the continuation. Until then, use [§17.1](#171-interim-step-completion).

---

## 18. Applying the infrastructure to the claim-details step

This chapter maps the [spec](claim-details-spec/claim-details-spec.md) and the [test plan](claim-details-spec/claim-details-test-plan.md) onto the infrastructure. It is not an implementation; it tells you which part of the infra serves each requirement and where you must build something or make a decision.

### 18.1 Where each requirement lives

| Spec section | Infra part | Status | Notes |
|---|---|---|---|
| §2 Page layout (process column right, info left) | `Shell` | ✅ ⚠️ | RTL puts steps on the right. Widths: see the `.step-tabs` class mismatch ([§10.1](#101-ims-shell)). |
| §2.1 Top bar, insured header, toolbar | `TopBar`, `InsuredHeader` | ❌ | G-05. Out of scope for the step, but the toolbar hosts the messages viewer (G-03). |
| §3 Tab heading `פרטי התביעה` | `steps[].label` | ⚠️ | The config says `'פרטי תביעה'`. Fix the label. |
| §3 Enabling rules (disabled after `stepName`, `alwaysEnabled`) | Index rule + `alwaysEnabled` | ✅ | |
| §3 `APPROVAL_AUTHORITY` visibility | Built-in rule | ✅ | |
| §3 Browse mode: every tab clickable | `enableAllSteps()` | ⚠️ | Nobody calls it yet; decide where (process `onEnter`?). |
| §3 Error icon from `invalidTabsList` | — | ❌ | G-15. |
| §3 Clicking a tab: exit action, then navigate | `selectStep` | ⚠️ | No exit hook (G-02); the screen-capture call (API-09) needs it. |
| §5 Summary header | Step sub-component reading the store | ✅ | Pure `computed`s over the process and the header lookups. Tooltips ❌. |
| §5.2 Buttons המשך / סגירת תהליך / מודל סיכונים | Plain `<button>`s | ⚠️ | No button component. Disabled state from `computed`s. |
| §5.3 Red alert line | `computed` list of messages | ✅ | Message texts come from the header lookup (`message`). |
| §6 Form B1–B11 | `imsForm` + controls + schema | ⚠️ | Per field in [§18.2](#182-the-form-field-by-field). |
| §6.3 Event list logic | Component signals + API calls | ✅ | `relevantEvents`, `eventList`, `showFullList` are UI state (component signals). The event lists from the server can go into a data service so they survive tab switches if needed. |
| §6.4 Final-decision lock | `computed` + `readonly`/`disabled` rules | ✅ | |
| §7 Contact persons table, collapse | — | ❌ | G-07. HTML table and a local `isCollapsed` signal. |
| §8 Contact person modal | — | ❌ | G-04, G-06. |
| §9.1 Initialisation calls | Step `onEnter` and/or component | ⚠️ | See [§18.3](#183-server-calls-must-match). |
| §9.2 Event date change | Field-change pattern + `mutate` + `mutation()` + `<ims-busy>` | ✅ | [§12.7](#127-reacting-to-a-field-change). The policies metadata goes to `AmbulatoryDataService.queryPoliciesMetaData`. |
| §9.3 Change tracking | Field-change pattern + `mutate` + `setCurrentStep('CLAIM_DETAILS')` | ✅ | `setCurrentStep` writes exactly `step`, `stepName`, `selectedTab` (test plan F-11). Decisions D-03, D-09, D-13 decide which fields are tracked and when. |
| §9.4 המשך | — | ❌ | G-01 → [§17.1](#171-interim-step-completion). Also needs G-03 and G-04. |
| §9.5 Close process modal | — | ❌ | G-04. |
| §9.6 Risk model, auto-open | — | ❌ | G-04. The auto-open check is a pure function of the process; run it when the step component starts. |
| §10.1 Read-only | `overrideReadonly` (already configured) + built-in rules + `readonly(path)` in the form | ✅ ⚠️ | G-10. The legacy look (opacity .8, not-allowed cursor) needs CSS. |
| §10.2 CONT mode | `processType` checks in `hidden`/`applyWhen` rules and `computed`s | ✅ | Both `ambulatoryConfig` and `ambulatoryContConfig` share the step. |
| §10.3 Validation visuals | — | ❌ | G-08. |
| §11 Data model | `ImsModels.AnyAmbulatoryProcess` | ⚠️ | Align nullability and add missing fields first ([§4.2](#42-the-real-models-ims-models)). |
| §14 Messages | — | ❌ | G-03. |

### 18.2 The form, field by field

`oc` = `processForm.superClaim.operativeClaims[0]`, `sc` = `processForm.superClaim`.

| # | Field | Control | Schema | Watch out |
|---|---|---|---|---|
| B1, B2 | claim number, claim type | read-only text (`computed`) | — | Not form fields. |
| B3 | `oc.hmoID` (whole object) | `ims-select emptyLabel=""` | `withOptions(…, () => sorted hmoCodeValueList, codeValueOptions)` | Sort by `value`. The values are left-padded with spaces (spec §16.4). Check that the sort order matches the legacy order. |
| B4 | `oc.externalInsurerId` (code) | `ims-select emptyLabel=""` | `codeValueCodeOptions` over `externalInsurenceCompanyList` | The infra stores a **number**. The legacy stores a string after a change (D-02). |
| B5 | `sc.submitedBy` (code) | `ims-select emptyLabel=""` | `codeValueCodeOptions`, sorted by code; `required` (0 is valid) | The infra stores a **number** (legacy: string, D-01). Default `1` when `openingSource !== 'BROADCAST'` and the value is null: set it once with `updateProcess` when the step starts. |
| B6 | `sc.sendSMSFlag` | ❌ boolean radio ([§12.8](#128-building-a-new-control)) | `validate` for null, **not** `required` ([§12.3](#123-schema-rules-behaviour-without-subscriptions)) | The work-in-progress code uses `required`, which rejects "לא". |
| B6b | `oc.agentNotification` | `ims-checkbox` with the `דיוור סוכן` label | `disabled(...)` | |
| B7 | `sc.medicalEventDate` | `ims-date-input` ⚠️ | custom max-date `validate`; `readonly` when a final decision exists | Native picker and browser format, not the legacy `DD/MM/YYYY` Hebrew picker (G-06). Check the epoch values against the baseline (UTC midnight). |
| B8 | event (`eventId`, `eventTypeId`, `eventDesciption`) | ❌ autocomplete | `disabled` when final decision or no date | Three process fields from one control: the control's value is the selected item, and the selection handler writes the three fields with `mutate`. The legacy behaviours F-01 to F-07 decide what "clear" and "partial text" mean. |
| B8b | +/− toggle | icon button | — | Component signal `showFullList`. |
| B9 | `oc.hmoInsurancePlan` | `ims-text-input` | — | |
| B10 | `oc.reasonForOpenClaim` | `ims-select emptyLabel=""` | `hidden` unless CONT; `required` | Already in the work in progress. |
| B11 | `oc.numOfChild` | `ims-number-input` | `hidden` unless the selected event is a child event of type 1 | The `hidden` rule reads the lookup `policyEventChildCodeValueTypeList` and `ctx.valueOf(oc.eventId)`. |

> **Decision D-01 / D-02.** By default the infra **fixes** the legacy string quirk: selects store numbers. If the team decides to **replicate** (test plan [§3](claim-details-spec/claim-details-test-plan.md#3-decisions-required-before-baselining)), use a mapping whose `value` is `String(item.code)`, keeping the untouched server value numeric.

### 18.3 Server calls must match

The test plan requires the same set of calls per action ([test plan §1.3, §5](claim-details-spec/claim-details-test-plan.md#5-server-interaction-catalogue)). How that interacts with the infra:

| Call | Legacy timing | Infra fit |
|---|---|---|
| API-01 `getHeaderCodeValue`, API-02 `getHealthClaimDetailsCodeValue`, API-03 `getMedicalEventList` | **Every step entry** | ⚠️ A lookup is called **once per page** ([§9.4](#94-caching-semantics-read-carefully)). The current config has `requiredLookups: ['claimDetailsCodeValue']`, so re-entering the step will **not** repeat API-02. Call these from the step `onEnter` (results into a data service), or add lookup refresh (G-11). |
| API-04 `getPoliciesMetaData` | Only after a date change | Field-change handler. Note that the process-level `enterProcess` hook already calls it once when the process opens. |
| API-05/06/07 contact means, types, relation types | Once per browser session | ✅ Lookups (once per page). One page = one process here, so "session" behaviour across processes is not reproduced. Check whether that matters (D-07). |
| API-08 `endClaimDetailsStep` | המשך | G-01, [§17.1](#171-interim-step-completion). Body = `store.process()` with `messages: []`. |
| API-09 `createScreenControlPage` | Leaving the step | G-02. |
| API-10 … API-22 | User actions | Component `mutation()`s calling the API service. |

### 18.4 Order of work that fits the infra

1. Align `ims-models` with spec §11 (nullability, missing fields).
2. Add the API methods to `AmbulatoryApiService` (and `HealthApiService`).
3. Decide D-01 … D-16 with the team ([test plan §3](claim-details-spec/claim-details-test-plan.md#3-decisions-required-before-baselining)).
4. Add the missing controls (boolean radio, autocomplete) to `infra/forms/controls`.
5. Build the step: the header sub-component, the form with `imsForm`, contact persons as a sub-component.
6. Wire behaviour: entry calls, event date change, change tracking, completion (interim).
7. Add the cross-cutting pieces as they become available (messages, modals, exit hook).

---

## 19. Rules for AI implementers (checklist)

1. Import through the path aliases (`@infra`, `@common/models`, `@common/utils`, `@ims-models`, `@ims-api-models`).
2. Never mutate the process. Use `mutate` or the update helpers, then `updateProcess` (or return from a hook).
3. Hooks: return a process, `inject()` before the first `await`, no `updateProcess` inside, handle errors yourself.
4. Predicates are pure and synchronous and return `[boolean, reason]`.
5. Step components extend `processStep<P, S>()` and have no inputs; read from the inherited members ([§11.1](#111-the-minimum)). They are destroyed on tab switch.
6. Call the inherited `inject…` members, `imsForm`, `getLookup`, `mutation` in field initializers (injection context).
7. Components must render correctly with the lookups' default values.
8. Apply `stepsVm().selectedStep.isReadonly` to the form yourself.
9. `required` rejects `false`. Use a `validate` rule for "boolean must be chosen".
10. Selects get their options from `withOptions` / `withLookupOptions`; choose the mapping by what the server stores (object vs code). De-duplicate keys.
11. Do not use lookups for data the legacy app reloads on every entry.
12. Do not invent infra APIs. If you need something from [§17](#17-what-the-infrastructure-does-not-contain-yet), either use the interim approach or add it to the infra deliberately, in the infra project, exported from `public-api.ts`, and say so.
13. Follow [AGENTS.md](../AGENTS.md): standalone components, signals, `@Service()`, `inject()`, native control flow, no `ngClass`/`ngStyle`, WCAG AA.
14. Keep the payload identical to the legacy app: same fields, same types, no UI-only fields in the process.

---

## 20. Glossary

| Term | Meaning |
|---|---|
| **Process (model)** | The server's JSON object for one case. The single source of truth on the client. |
| **Process type** | The `processType` literal, for example `AMBULATORY_HEALTH_CLAIM`. Selects the config. |
| **Mapper** | A union of all process interfaces an app supports (`FakeMapper`, `ImsModels.AnyProcess`). |
| **Config** | `ProcessConfig`: steps, infos, lookups, hooks and rules for one process type. |
| **Definition** | Everything in a config except the step components, created with `defineProcess`. Component types are derived from it. |
| **Builder** | The result of `withComponents`: builds the config of a given process type. |
| **Step** | A workflow tab. Has a server name (`CLAIM_DETAILS`). |
| **Info** | A side tab that is not part of the workflow. |
| **`stepName`** | The furthest step reached. Steps up to it are enabled. |
| **`selectedTab`** | The step on screen. |
| **Hook** | `onEnter` of the process or of a step: `(process) => newProcess`. |
| **Predicate** | `(process, user) => [boolean, reason]`. |
| **Lookup** | Cached reference data loaded by key from the config. |
| **VM (view model)** | `stepsVm` / `infosVm`: computed descriptions of the tabs. |
| **Adapter** | Your implementation of login and getProcess. |
| **Data service** | A root service with signals for server data that is not part of the process. |

---

## 21. File index

| Concern | File |
|---|---|
| Public API of the infra | [infra/src/public-api.ts](../projects/infra/src/public-api.ts) |
| `provideInfra`, `withAdapter`, `withConfigs` | [provider/provide-infra.ts](../projects/infra/src/lib/provider/provide-infra.ts) |
| Bootstrap sequence | [services/bootstrap.service.ts](../projects/infra/src/lib/services/bootstrap.service.ts) |
| Config types | [services/configuration/config.model.ts](../projects/infra/src/lib/services/configuration/config.model.ts) |
| Types derived from a definition | [services/configuration/process-definition.ts](../../projects/infra/src/lib/services/configuration/process-definition.ts) |
| `processStep()` and step context types | [steps/process-step.ts](../../projects/infra/src/lib/steps/process-step.ts), [steps/step-context.ts](../../projects/infra/src/lib/steps/step-context.ts) |
| `defineProcess()`, `processes()` | [services/configuration/config.lib.ts](../projects/infra/src/lib/services/configuration/config.lib.ts) |
| Adapter interface | [services/injected/infra-adapter.ts](../projects/infra/src/lib/services/injected/infra-adapter.ts) |
| Lookups | [services/lookups/lookups.service.ts](../projects/infra/src/lib/services/lookups/lookups.service.ts), [get-lookup.ts](../projects/infra/src/lib/services/lookups/get-lookup.ts) |
| Process store | [stores/process/process.store.ts](../projects/infra/src/lib/stores/process/process.store.ts), [process.updaters.ts](../projects/infra/src/lib/stores/process/process.updaters.ts), [process.injector.ts](../projects/infra/src/lib/stores/process/process.injector.ts) |
| Step / info rules | [view-models/steps/steps.helpers.ts](../projects/infra/src/lib/stores/process/view-models/steps/steps.helpers.ts), [view-models/infos/infos.helpers.ts](../projects/infra/src/lib/stores/process/view-models/infos/infos.helpers.ts) |
| Config and login stores | [stores/config/](../projects/infra/src/lib/stores/config), [stores/login/](../projects/infra/src/lib/stores/login) |
| Shell, busy, top bar, header | [components/page/](../projects/infra/src/lib/components/page) |
| Tabs widget | [components/widgets/tabs/](../projects/infra/src/lib/components/widgets/tabs) |
| Debug step | [components/process/default-step/](../projects/infra/src/lib/components/process/default-step) |
| `imsForm` | [forms/ims-form.ts](../projects/infra/src/lib/forms/ims-form.ts) |
| Controls | [forms/controls/](../projects/infra/src/lib/forms/controls) |
| Options | [forms/schema/](../projects/infra/src/lib/forms/schema) |
| Validators | [validators/](../projects/infra/src/lib/validators) |
| `mutation`, `getContextRunner`, `waitForSignal/Resource` | [utils/](../projects/infra/src/lib/utils) |
| Styles and tokens | [styles/](../projects/infra/src/lib/styles) |
| Base process, adapter contracts, immutables | [common/](../projects/common) |
| Demo app (reference usage) | [process-app/src/app/](../projects/process-app/src/app) |
| Real app config and services | [ims-app/src/app/](../projects/ims-app/src/app) |
| Ambulatory process | [ims-app/…/claims/health/ambulatory/](../projects/ims-app/src/app/processes/claims/health/ambulatory) |
| Earlier design notes | [documentation/forms.md](../documentation/forms.md), [documentation/lookups.md](../documentation/lookups.md), [documentation/immutables.md](../documentation/immutables.md), [todo.md](../todo.md) |
