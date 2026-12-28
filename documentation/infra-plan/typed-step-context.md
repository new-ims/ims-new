# Typed process-step context: implementation plan

> **This plan is done, and is kept as history.** The design changed along the way, so some of the plan
> below no longer matches the code, and `processes-models.ts` no longer exists.
>
> - [What we actually did](#what-we-actually-did): the result, and where it differs from the plan
> - [User manual](#user-manual-typed-step-components): how to use it

## Goal

Let a reusable step component declare the process types and step name it
supports, then obtain the active process, store, config and lookup signals
without importing a particular process config or repeating those types.

The immediate example is `HolidayEntry`, shared by `holiday` and
`holiday-cont`.

## Agreed behavior

- The application has exactly one process identity and process type for its
  lifetime. The process object can be replaced with a new state of that same
  process. The active config and process type do not change.
- A component's second type parameter is one step name. That name must be
  valid for **every** process type in its first type parameter.
- Lookups are inferred from the process types and step name, not supplied as
  a third type parameter.
- At runtime, the lookup object contains **all lookups required by the active
  config's step**. Its properties are lookup signals.
- At compile time, a shared component can directly access only keys required
  by every supported process. A lookup with the same key across the group must
  have the same value type. A shared component with conflicting types for a
  common key must fail type checking.
- The lookup object retains a union of per-process shapes, allowing an `in`
  check to narrow it and expose additional typed keys. A separate
  discriminated context supports narrowing by process type.
- The process signal exposed to a step is non-null. If a step requests it
  before a process exists, fail explicitly instead of fabricating a value.
- Do not change process-store update behavior or add process identity guards.
- Do not change component creation timing or its existing implementation.
  Although required lookups are intended to load before step creation, the
  current implementation may create a component before they resolve. Keep
  lookup signals and defaults working in that situation. Failure handling is
  out of scope.
- Prefer `extends processStep<P, S>()`. Verify it with the Angular compiler
  first; if Angular rejects it, stop and discuss alternatives rather than
  silently switching APIs.

## Intended component API

Illustrative names below express the agreed API; the implementation must make
the signatures compile and preserve inference:

```ts
class HolidayEntry extends processStep<FakeModels.AnyHolidayProcess, 'ENTER'>() {
  readonly process = this.injectActiveProcess();       // Signal<AnyHolidayProcess>
  readonly store = this.injectActiveProcessStore();    // typed store
  readonly config = this.injectActiveConfig();         // actual active config object
  readonly processType = this.injectProcessType();     // constant, not a signal
  readonly lookups = this.injectActiveLookups();       // object of lookup signals
  readonly context = this.injectActiveContext();       // paired, discriminated context

  readonly form = this.imsForm((path) => {
    withOptions(path.vacationType, this.lookups.vacationTypes);
  });
}
```

The factory supplies the process type to `this.imsForm(...)`; TypeScript
cannot infer it for a standalone `imsForm(...)` merely from the enclosing
class. `withOptions` already accepts a signal of options.

For differing step lookup requirements, the inferred lookup shape should act
like this:

```ts
// Process A requires X and Y; process B requires X and Z.
declare const lookups:
  | { X: Signal<SharedX>; Y: Signal<AValue> }
  | { X: Signal<SharedX>; Z: Signal<BValue> };

lookups.X();                    // allowed
if ('Y' in lookups) {
  lookups.Y();                  // allowed after narrowing
}
```

The active runtime object has `X` and `Y` for process A, or `X` and `Z` for
process B. Do not remove active-process keys merely because they are not
common to the group.

For narrowing by process type, the paired context must preserve the
association between each process discriminator, process signal, config, store
and lookup shape:

```ts
const context = this.context;
if (context.processType === 'holiday') {
  // context.process, context.config, context.store and context.lookups
  // are typed for the holiday process.
}
```

A separately injected `processType` variable cannot automatically narrow a
separately injected `lookups` variable in TypeScript. The paired context is
provided for that case; individual injection methods remain available.

## Type architecture

The compiler needs to resolve this relationship independently of runtime
injection:

```text
process type -> step name -> required lookup keys -> lookup value types
```

The current types erase the relationship: `ProcessStep.name` is `string`,
`requiredLookups` is a widened array, and `ProcessConfig.steps` is an array of
uniform step types. A runtime-loaded config cannot supply TypeScript types.
The config also imports its components, so deriving a component's base class
from that complete config creates a circular inference dependency.

Split the configuration into:

1. A **component-independent definition** containing lookup definitions and
   a literal-preserving step-to-required-lookups declaration.
2. The **runtime config**, which reuses the definition and adds components,
   labels, hooks and the remaining config.

Lookup getter return types supply lookup value types. Required lookup lists
are declared once in the definition and reused in the runtime config. Each
runtime config must be checked against its definition.

At the application composition point, associate each process discriminator
with its definition. Bind the step factory to that type association once so
components use exactly `processStep<P, S>()`. A component does not import a
concrete config. Use type-only imports as needed to preserve lazy loading.

## Implementation changes

### 1. Config model and builders

**Change:** [`config.model.ts`](../../projects/infra/src/lib/services/configuration/config.model.ts)

- Define a process definition type containing typed lookup definitions and
  step names mapped to their literal `requiredLookups` declarations.
  Preserve both plain lookup keys and `{ key, timing: 'afterEnter' }`.
- Infer each lookup's value type from `Awaited<ReturnType<getter>>`; check
  its default against that value type rather than inferring the value solely
  from an empty `[]` default.
- Add type utilities that derive, from the application definition map:
  - valid step names for a process and the common valid step names for a union;
  - the required lookup keys and lookup value types for each process/step;
  - a union of per-process lookup-signal objects;
  - a union of paired contexts discriminated by process type.
- Require the same value type for common required lookup keys. The checks
  should not accidentally accept `any` or rely on function-parameter
  variance alone.
- Preserve the correlation between a concrete process and its config.
  `ProcessConfig<HolidayProcess, ...>` cannot safely be treated as a config
  whose callbacks accept every `AnyHolidayProcess`. The active config exposed
  to a shared component is the union of actual config types; the discriminated
  context narrows the process and config together.
- Replace `Type<any>` as the step registration contract with a typed component
  contract. Continue to support configured steps without a component and the
  existing default-step behavior. Info-tab components are outside this change.

**Change:** [`config.lib.ts`](../../projects/infra/src/lib/services/configuration/config.lib.ts)

- Add definition/building helpers that preserve literal step names, lookup
  keys and `afterEnter` markers through inference. Make the runtime config
  reuse the definition's actual lookup and step requirement declarations.
- Update `processes()`, `builder()`, `config()` and `createConfig()` so that
  single-process and group configs are checked against the application
  definition map. Do not let the existing group-builder cast conceal an
  incompatible member.
- Bind the application-specific step factory to that map once. The public
  component call remains `processStep<P, S>()`.
- Check every configured component against its process and step:
  - the component supports the concrete process;
  - the component's step equals the configured step;
  - that step is declared for all processes in the component's process union;
  - common required lookup types match across that union; and
  - each config's actual lookup definitions and step requirements match its
    process definition.
- Do not preserve an untyped component-registration escape hatch for the demo.
  Migrate its existing step components instead.

**Change:** [`provide-infra.ts`](../../projects/infra/src/lib/provider/provide-infra.ts)
and `ConfigRegistry` in `config.model.ts`.

- Retain the process/config association through `withConfigs` and each lazy
  loader. A loader registered for a process discriminator must be checked
  against that discriminator's config definition.
- Keep runtime configs lazy-loaded. The application type map must not cause
  eager runtime imports of every config.

### 2. Component-independent application definitions

**Add:** a holiday definition near
[`holiday/config.ts`](../../projects/process-app/src/app/processes/holiday/config.ts).

- Extract the existing `days`, `primes`, `culturalActivities`,
  `accommodationTypes`, `vacationTypes`, `holidayActivities`, and
  `transportTypes` lookup definitions, preserving their defaults and getters.
- Declare `ENTER`, `REQUEST`, `SCHEDULE`, `TASKS-SYNCHRONIZE`, and
  `APPROVAL_AUTHORITY` and their existing required lookup lists. Preserve
  `SCHEDULE`'s `afterEnter` timing.
- Keep this definition independent of step components and the runtime config.
  Both holiday process types can share it. The runtime config reuses it
  instead of maintaining duplicate requirements.
- Infer lookup values from the actual getter definitions, not a separate
  manually maintained lookup-value interface.

**Change:** [`processes-models.ts`](../../projects/process-app/src/processes-models.ts)
and, if needed, add a component-independent radiant-health definition.

- Associate `holiday`, `holiday-cont` and `radiant-health` with their
  respective `FakeModels.FakeMapper` members and definitions. The current
  empty radiant-health step list must remain valid.
- Bind/export the app's config builders and `processStep` factory from that
  association. Use type-only imports where appropriate.

### 3. Step injection API and generated base class

**Add:** an infra step-context/injection module and step factory, exported from
[`public-api.ts`](../../projects/infra/src/public-api.ts).

- Provide the following inherited methods, deriving their types from `P`, `S`
  and the bound application definition map:

  | Method | Result |
  |---|---|
  | `injectActiveProcess()` | Non-null, read-only `Signal<P>`, backed by the existing process store. |
  | `injectActiveProcessStore()` | Existing process store with its process and update APIs typed for `P`. |
  | `injectActiveConfig()` | The actual active config object, typed as the union of configs for `P`. |
  | `injectProcessType()` | The fixed active process discriminator, typed as the discriminator union for `P`; not a signal. |
  | `injectActiveLookups()` | Object of signals for all required lookups in the active runtime step; statically typed as a union of per-process lookup-object shapes. |
  | `injectActiveContext()` | A discriminated union pairing the concrete process type with its process signal, typed store, config and lookup object. |
  | `imsForm(schema)` | Existing `imsForm<P>` with `P` already bound, preserving its schema and two-way store behavior. |

- Follow Angular injection-context rules: inherited injection methods used in
  field initializers must work during component construction. Any helper that
  is intended for use later must capture/use an appropriate `Injector` rather
  than calling `inject()` outside an injection context.
- Obtain active config, process type, process and current step from the
  existing stores; obtain lookup signals from the existing lookup service.
  Resolve the runtime lookup keys from the active config's required lookups
  for the selected step. Preserve one actual active-config object, not a
  separately constructed config snapshot.
- Provide all active lookup keys at runtime, but preserve their per-process
  union type so direct access is limited to common keys and `in` narrowing
  exposes process-specific keys.
- Read the active selected step at the component's existing creation point.
  Do not add a new outlet, a step-scoped injector to the shell, or another
  component-instantiation path. Preserve the existing component lifecycle.
- Check that a process and config are present when required by the injection
  API; report an explicit error if a non-null process signal cannot be
  provided. TypeScript generics are erased: confine any unavoidable type
  assertion to the validated registration/injection boundary, rather than
  presenting an arbitrary caller-supplied generic as proof of the active type.
- Constructing or enumerating the lookup object must not eagerly start
  otherwise-unrequested lookups. Preserve existing behavior when a lookup
  signal is requested or read, including `afterEnter` timing for lookups that
  were not requested early.

**Change:** [`process.injector.ts`](../../projects/infra/src/lib/stores/process/process.injector.ts)
and [`process.store.ts`](../../projects/infra/src/lib/stores/process/process.store.ts)
only as needed to expose the correctly typed view.

- The store initially contains `null`. The injected step process signal is
  non-null only after an explicit presence check; it continues to reflect
  subsequent store updates.
- Retain the store's existing update/reset semantics. Do not add rejection of
  different process IDs or types, or change store behavior as part of this work.
- If typed `selectStep` and `setCurrentStep` methods are exposed through the
  step's typed store, constrain them to the definition's valid step names
  without changing their runtime implementation.

**Do not change** [`shell.html`](../../projects/infra/src/lib/components/page/shell/shell.html),
the dynamic component outlet, or step creation timing for this feature.

### 4. Lookup and form integration

**Change:** [`get-lookup.ts`](../../projects/infra/src/lib/services/lookups/get-lookup.ts)
and, only where needed, [`lookups.service.ts`](../../projects/infra/src/lib/services/lookups/lookups.service.ts).

- Resolve injected lookup signals from the active config's lookup definitions
  and the current step's declared keys. Reuse the existing lookup resources;
  do not call the getter separately or copy its value into another store.
- Keep the existing defaults, loading, caching, failure behavior and
  before-entry/`afterEnter` behavior. The application does not switch process
  type or process ID; do not clear lookups merely because the same process
  object is replaced with an updated state.
- Support services and hooks using the active config without importing a
  hard-coded config. The holiday
  [`config.ts`](../../projects/process-app/src/app/processes/holiday/config.ts)
  and [`entires.ts`](../../projects/process-app/src/app/processes/holiday/services/entires.ts)
  currently call `getLookup(holidayConfig, 'days')`. Migrate those calls while
  preserving their current loading behavior and hook order.
- Keep existing public helpers usable or migrate their callers deliberately.
  Do not add a separate lookup-failure policy in this work.

**Change:** [`ims-form.ts`](../../projects/infra/src/lib/forms/ims-form.ts)
and [`with-options.ts`](../../projects/infra/src/lib/forms/schema/with-options.ts)
only as needed.

- Reuse `imsForm<P>` for the inherited method; do not introduce a second
  form/store synchronization mechanism.
- Use the existing `withOptions` support for signals from `lookups`, or add a
  typed convenience overload if necessary. Preserve typed mappings, reactive
  option updates and existing select behavior.
- Preserve form initial data, store-to-form updates and form-to-store updates.

### 5. Demo migration and documentation

**Change:** [`holiday/config.ts`](../../projects/process-app/src/app/processes/holiday/config.ts),
[`holiday-entry.ts`](../../projects/process-app/src/app/processes/holiday/components/holiday-entry/holiday-entry.ts),
and [`holiday-request.ts`](../../projects/process-app/src/app/processes/holiday/components/holiday-request/holiday-request.ts).

- Build both holiday configs from the shared definition and register the
  existing step components through the checked API.
- Migrate the demo step components to the typed contract. Remove
  `HolidayEntry`'s static `holidayConfig` import and use the injected lookup
  signals and typed form method.
- Preserve existing form fields, option mappings, cascading activity filtering,
  lookup behavior, and form/store updates. Do not change `HolidayRequest`'s
  independent demo form behavior as unrelated work.

**Change:** [`forms.md`](../forms.md) and
[`infrastructure-guide.md`](infrastructure-guide.md).

- Document the definition/config split, the two-parameter step factory, all
  inherited injection methods, signal-valued lookups, discriminated-context
  narrowing, and checked registration. Replace shared-component examples that
  import a concrete process config.

## Verification

1. **Angular spike first:** build an example using the generated base class
   with the real Angular AOT compiler and a dynamically rendered step. Verify
   inherited field-initializer injection and lazy loading. If this fails,
   stop and discuss the alternative API.
2. **Compile-time checks:** both holiday configs accept the shared component;
   reject a step not present in every process, an incompatible component and
   config pairing, and incompatible value types for a shared required lookup.
   Verify direct access to common keys, `in` narrowing of lookup-specific keys,
   and process-type narrowing of the paired context. Run these checks under
   the repository's actual TypeScript settings; do not assume
   `strictFunctionTypes` is enabled.
3. **Runtime context:** boot each process type in a separate application
   instance with deliberately different lookup values. Verify that every
   injected member refers to that instance's active process/config and that
   the runtime lookup object contains every key required by its active step.
4. **Signals and form:** verify a lookup signal updates from its default to
   its loaded value when the component is created early; initial process data
   appears in the form, user edits update the store, external store updates
   appear in the form, and cascading lookup options remain reactive.
5. **Compatibility:** verify the existing component outlet and creation timing,
   lookup loading/default behavior, `afterEnter` ordering, store updates and
   hook behavior remain unchanged. A missing process at step injection fails
   explicitly; do not add a new lookup-failure policy.
6. Run targeted tests, compile-time negative cases, infra library and app
   builds, including AOT. `angular.json` currently references
   `projects/infra/tsconfig.spec.json`, which is not present; if the test
   target fails for that reason, add the minimal test configuration needed.

---

# What we actually did

**Status: complete.** We reached the goal, but not by the route the plan describes. This part records
what was built, where it differs from the plan, and what is still open. If you only want to use the
result, skip to the [user manual](#user-manual-typed-step-components).

## The result in short

A step component now names its process types and its step, and gets everything else from that:

```ts
export class HolidayEntry extends processStep<FakeModels.AnyHolidayProcess, 'ENTER'>() {
  readonly lookups = this.injectActiveLookups();
}
```

- `HolidayEntry` no longer imports a config. The same component works for `holiday` and `holiday-cont`,
  and always reads the config of the process that is open.
- The compiler knows which steps a process has, which lookups each step requires, and their types.
- Each step is written once, in one config file.
- The connection between a process type and its config is written once, in `app.processes.ts`.

## How the pieces connect

```text
config.ts            defineProcess(...)       everything except the components
                          │
                          ▼
                     .withComponents(...)     → a builder
                          │
                          ▼
app.processes.ts     processRegistry          process type → builder
                          │
          ┌───────────────┴────────────────┐
          ▼                                ▼
  at runtime                        at compile time
  the bootstrapper loads the        processStep<P, S>() uses the type of
  active builder and runs it        the registry to find steps and lookups
```

## Where we changed the plan

| The plan said | What we did | Why |
|---|---|---|
| Split each config into a separate definition and a runtime config | One config file. Only the components are attached separately, with `withComponents` | The split listed every step twice |
| Keep `builder()` and `config()`, checked against a definition map | Replaced both with `defineProcess` | One function covers a single process type and a group |
| Keep a map from process types to definitions in `processes-models.ts` | Deleted that file. The types come from `processRegistry` in `app.processes.ts` | The map repeated what the registry already says |
| Registry loaders return a finished config | They return a builder, and the bootstrapper calls it with the process type | Nothing imported the finished configs, and one builder can serve several process types |
| `steps` is a list | `steps` is an object, with the step name as the key | TypeScript can look up a step by its name |
| Take the lookups from the selected step | Take them from the step the component is registered for, and use the selected step only as a fallback | `selectStep` does not update the selected tab when the user returns to the process's current step, so the selected step can be the wrong one |
| Keep the public lookup helpers, or migrate their callers | Removed `withLookupOptions`; added `injectLookups` | `withOptions` already accepts a lookup signal. Hooks needed a way to read lookups without importing a config |

### Why the components are separate

A component gets its lookup types from the config. If the config also contained the component, each
type would need the other one first, and TypeScript rejects that circle. We checked: it fails even if
the config does not check the component's type at all. Everything else can stay in one object.

## What changed in the code

**Infrastructure** (`projects/infra/src/lib`)

| File | Change |
|---|---|
| [`process-definition.ts`](../../projects/infra/src/lib/services/configuration/process-definition.ts) | New. The types that lead from a process type and a step to its lookups |
| [`step-context.ts`](../../projects/infra/src/lib/steps/step-context.ts) | New. The types of the members a step component inherits |
| [`process-step.ts`](../../projects/infra/src/lib/steps/process-step.ts) | New. The base class behind `processStep` |
| [`lookup-signals.ts`](../../projects/infra/src/lib/services/lookups/lookup-signals.ts) | New. The object of lookup signals, and `injectLookups` |
| [`config.lib.ts`](../../projects/infra/src/lib/services/configuration/config.lib.ts) | `defineProcess` and `processes` replace the old builders |
| [`config.model.ts`](../../projects/infra/src/lib/services/configuration/config.model.ts) | Types for definitions, step components, builders and the registry |
| [`provide-infra.ts`](../../projects/infra/src/lib/provider/provide-infra.ts) | `withConfigs` checks a registry of builders |
| [`bootstrap.service.ts`](../../projects/infra/src/lib/services/bootstrap.service.ts) | Loads the builder and calls it with the process type |
| [`with-options.ts`](../../projects/infra/src/lib/forms/schema/with-options.ts) | `withLookupOptions` removed |

**Demo app** (`projects/process-app/src/app`)

| File | Change |
|---|---|
| [`app.processes.ts`](../../projects/process-app/src/app/app.processes.ts) | New. Holds `processRegistry`; exports `processStep` and `injectLookups` |
| [`app.config.ts`](../../projects/process-app/src/app/app.config.ts) | Passes `processRegistry` to `withConfigs` |
| [`holiday/config.ts`](../../projects/process-app/src/app/processes/holiday/config.ts), [`radiant-health/config.ts`](../../projects/process-app/src/app/processes/radiant-health/config.ts) | Use `defineProcess` and export a builder |
| [`holiday-entry.ts`](../../projects/process-app/src/app/processes/holiday/components/holiday-entry/holiday-entry.ts), [`holiday-request.ts`](../../projects/process-app/src/app/processes/holiday/components/holiday-request/holiday-request.ts) | Extend `processStep` |
| [`entires.ts`](../../projects/process-app/src/app/processes/holiday/services/entires.ts) | Hooks use `injectLookups` and are generic |

We also added `projects/infra/tsconfig.spec.json`, which `ng test infra` needed, and updated
[forms.md](../forms.md), [lookups.md](../lookups.md) and the [infrastructure guide](infrastructure-guide.md).

**What did not change:** the shell, when components are created, the store's update behavior, and how
lookups are loaded, cached and fail.

## How we checked it

- **Angular spike.** Before writing the real code, we built and ran a small lazy-loaded component with a
  generated base class, using the production compiler.
- **Tests.** `ng test infra` runs 18 tests. Half of them check behavior, mostly by rendering real steps
  through the shell. The other half are type tests, which also confirm that wrong code is rejected.
- **Builds.** The production build of the demo app passes, and the library compiles with Angular's
  library settings.
- **Browser.** In the demo's holiday process we checked the form, the cascading options, tab switching,
  and the order of lookups and hooks.

## Known limits and open points

- **`ng build infra` fails**, as it did before this work. The packager does not accept source files
  outside `infra/src`, and the library uses `@common`.
- **`radiant-health` crashes when it is opened**, because it has no steps and the step view expects at
  least one. This is also older than this work.
- **`holiday-cont` was not opened in the browser**, because the demo has no mock process for it. The
  tests cover shared components with two test process types.
- **The first download grew** from about 225 kB to 287 kB (63 kB to 79 kB compressed). `app.processes.ts`
  loads at startup, and `processStep` brings the forms code with it.
- **`ims-app` is not in this repository** and still has to be migrated. See
  [Moving old code](#moving-old-code) below.

---

# User manual: typed step components

This manual teaches you how to add a process and write its step components. It covers only what is new.
For everything else, see the [infrastructure guide](infrastructure-guide.md).

We will build one small example from start to finish: a **course registration**. A student types a name
and picks a course.

## The idea

Think of a restaurant:

- The **definition** is the menu. It lists the steps and what each step needs.
- A **step component** is a cook. It says "I make the `DETAILS` step", and gets exactly the ingredients
  the menu lists for it.
- The **registry** is the sign at the entrance. It says which menu belongs to which kind of customer.

You write the menu once. TypeScript reads it and checks everybody else's work.

| Word | Meaning |
|---|---|
| Process type | The name of a kind of process, such as `'course'` |
| Definition | Everything about a process except its components. Made with `defineProcess` |
| Builder | The definition with its components attached. Made with `withComponents` |
| Registry | The list that connects each process type to its builder |
| Lookup | A list or value loaded from the server, such as the available courses |

## Lesson 1: describe the data

First, the shape of the process. We have two process types, a new registration and a continued one, with
the same fields:

```ts
// file: projects/fake-models/models/course-process.ts
import { Model } from '@common/models';

export interface CourseProcessBase<T extends string> extends Model.BaseProcess<T> {
  readonly studentName: string;
  readonly course: Model.CodeValue | null;
}

export interface CourseProcess extends CourseProcessBase<'course'> {
  '@class': 'CourseProcess';
}

export interface CourseContProcess extends CourseProcessBase<'course-cont'> {
  '@class': 'CourseContProcess';
}

export type AnyCourseProcess = CourseProcess | CourseContProcess;
```

Export the file from `_types.ts`, and add `AnyCourseProcess` to `FakeMapper`, the list of all processes
the app supports.

## Lesson 2: write the definition

The config file has two statements. The first one is the definition:

```ts
// file: projects/process-app/src/app/processes/course/config.ts
import { inject } from '@angular/core';
import type { FakeModels } from '@fake-models';
import { defineProcess } from '@infra';
import { CourseDetails } from './components/course-details';
import { CourseService } from './services/course.service';

const course = defineProcess<FakeModels.AnyCourseProcess>()((processType) => ({
  processName: processType === 'course' ? 'New registration' : 'Continued registration',
  verifyInsured: false,

  lookups: {
    courses: { default: [], getter: () => inject(CourseService).getCourses() },
    maxStudents: { default: 0, getter: () => inject(CourseService).getMaxStudents() },
  },

  steps: {
    DETAILS: { label: 'Details', requiredLookups: ['courses'] },
    SUMMARY: { label: 'Summary', requiredLookups: ['maxStudents'] },
  },

  infos: [],
}));

export const courseBuilder = course.withComponents({
  DETAILS: CourseDetails,
});
```

Read it from top to bottom:

1. `defineProcess<AnyCourseProcess>()` says which process types this definition is for. Notice the extra
   `()`. You choose the process types, and TypeScript works out the rest in the second call.
2. `processType` is the type that is being built. Use it when the two types differ, as in `processName`.
3. `lookups` declares the data this process can load. The type of each lookup comes from its getter.
4. `steps` declares the steps. **The key is the step name**, and **the order is the order of the tabs**.
5. `requiredLookups` says what each step needs. If you misspell a lookup, the compiler tells you.

The second statement, `withComponents`, attaches the components. `SUMMARY` has no component yet, so
leave it out and the infra shows a default page for it.

> **Why not write `component:` inside the step?** Because the component learns its types from this
> definition. If the definition also contained the component, each one would wait for the other, and
> TypeScript would give up. So: first the menu, then the cooks.

## Lesson 3: register the process

Add one line per process type to `app.processes.ts`. Both lines use the same builder:

```ts
// file: projects/process-app/src/app/app.processes.ts
import { processes } from '@infra';

export const processRegistry = {
  // ... the existing processes
  'course': () => import('./processes/course/config').then((m) => m.courseBuilder),
  'course-cont': () => import('./processes/course/config').then((m) => m.courseBuilder),
};

export const { processStep, injectLookups } = processes<typeof processRegistry>();
```

You do not call the builder yourself. When the app starts, the infra finds out which process type is
open, loads its builder, and calls it.

If you forget a process type, or give it the builder of another process, `app.config.ts` stops compiling.

## Lesson 4: write a step component

```ts
// file: projects/process-app/src/app/processes/course/components/course-details.ts
import { Component } from '@angular/core';
import { FormField, FormRoot } from '@angular/forms/signals';
import type { FakeModels } from '@fake-models';
import { codeValueOptions, FieldWrapper, Select, TextInput, withOptions } from '@infra';
import { processStep } from '../../../app.processes';

@Component({
  selector: 'app-course-details',
  imports: [FormRoot, FormField, FieldWrapper, Select, TextInput],
  template: `
    <form [formRoot]="form">
      <ims-field-wrapper label="Student name">
        <ims-text-input [formField]="form.studentName" />
      </ims-field-wrapper>
      <ims-field-wrapper label="Course">
        <ims-select [formField]="form.course" emptyLabel="Choose a course" />
      </ims-field-wrapper>
    </form>
  `,
})
export class CourseDetails extends processStep<FakeModels.AnyCourseProcess, 'DETAILS'>() {
  readonly lookups = this.injectActiveLookups();

  readonly form = this.imsForm((path) => {
    withOptions(path.course, this.lookups.courses, codeValueOptions);
  });
}
```

The important line is this one:

```ts
extends processStep<FakeModels.AnyCourseProcess, 'DETAILS'>()
```

It says: "I am the `DETAILS` step, for both kinds of course registration." From these two facts
TypeScript knows that `this.lookups.courses` exists and what it contains. `this.lookups.maxStudents` is
an error here, because `DETAILS` does not require it.

The form is connected to the process in both directions. When the user types, the process is updated.
When something else updates the process, the form shows it. You do not need to write code for this.

### What a step component can ask for

| Call | What you get |
|---|---|
| `this.injectActiveProcess()` | The process, as a signal. It always has a value |
| `this.injectActiveLookups()` | One signal for each lookup your step requires |
| `this.imsForm(schema)` | A form over the process |
| `this.injectActiveProcessStore()` | The store, for example to call `updateProcess` |
| `this.injectActiveConfig()` | The config of the open process |
| `this.injectProcessType()` | The process type. It never changes, so it is not a signal |
| `this.injectActiveContext()` | All of the above except the form, in one object ([Lesson 6](#lesson-6-share-a-component-between-different-processes)) |

**Rule:** call these where you declare a field, as in the example, or in the constructor. Later, for
example in a click handler, Angular no longer allows it. Save the result in a field and use the field.

### Reading a lookup

A lookup is a signal, so read it with `()`:

```ts
this.lookups.courses()
```

- Until the data arrives you get the `default` from the definition, for example an empty list. Then the
  signal updates by itself. Make sure your component also looks right with the default.
- A lookup starts loading when you first touch its property. The infra already loads your
  `requiredLookups` when the user enters the step, so usually you do not need to think about it.
- Do not use `Object.values(this.lookups)` or `{ ...this.lookups }`. They touch every property.

## Lesson 5: read a lookup in a hook

A hook, such as `onEnter`, is a function and not a component, so it has no `this.lookups`. Use
`injectLookups` instead:

```ts
// file: projects/process-app/src/app/processes/course/services/course-hooks.ts
import type { FakeModels } from '@fake-models';
import { injectLookups } from '../../../app.processes';

export async function chooseFirstCourse<P extends FakeModels.AnyCourseProcess>(process: P): Promise<P> {
  const courses = injectLookups<FakeModels.AnyCourseProcess>().courses();
  return { ...process, course: process.course ?? courses[0] ?? null };
}
```

Then use it in the step:

```ts
DETAILS: {
  label: 'Details',
  requiredLookups: ['courses'],
  onEnter: (process) => chooseFirstCourse(process),
},
```

Three things to remember:

1. **Call `injectLookups` before the first `await`.** After an `await`, Angular no longer allows it.
2. **Put the lookup in `requiredLookups`.** The infra then waits for it before calling `onEnter`, so you
   get the real data and not the default. (A lookup marked `timing: 'afterEnter'` is loaded after the
   hook.)
3. **Write `<P extends ...>(process: P): Promise<P>`.** It promises that a `course` process stays a
   `course` process. If the definition covers several process types, the compiler asks for this promise.

> **When can I write the hook inside the definition?** When its result does not depend on a lookup. If
> the hook returns something calculated from `injectLookups`, as here, it must be a separate function
> with a declared return type. Otherwise you get the same circle as in Lesson 2.

## Lesson 6: share a component between different processes

`course` and `course-cont` share one definition, so sharing a component between them was free. What if
another process has its **own** definition?

Suppose there is also a `workshop` process. Its `DETAILS` step also needs `courses`, and it needs `rooms`
as well:

| | `courses` | `rooms` |
|---|---|---|
| `DETAILS` in `course` | yes | no |
| `DETAILS` in `workshop` | yes | yes |

List both process types, and let the component handle the difference:

```ts
export class SharedDetails extends processStep<
  FakeModels.AnyCourseProcess | FakeModels.WorkshopProcess,
  'DETAILS'
>() {
  readonly lookups = this.injectActiveLookups();

  // Both processes require it, so you can use it directly.
  readonly courses = this.lookups.courses;

  // Only one process requires it, so check first.
  readonly rooms = 'rooms' in this.lookups ? this.lookups.rooms : null;
}
```

If you need to know which process is open, use the context. One `if` narrows everything in it:

```ts
readonly context = this.injectActiveContext();

readonly title = computed(() => {
  const context = this.context;
  if (context.processType === 'workshop') {
    // Here TypeScript knows that this is a workshop.
    return `Workshop with ${context.process().seats} seats, ${context.lookups.rooms().length} rooms`;
  }
  return 'Course';
});
```

This works only with the context. Checking a separate `processType` field tells TypeScript nothing about
a separate `lookups` field.

Two rules for shared components:

- The step name must exist in **every** process you list.
- A lookup that they all require must have the **same type** in all of them.

## When something goes wrong

The messages can be long. Read the first lines, and look for your mistake here:

| What the message says | What is wrong | What to do |
|---|---|---|
| `Type '"DETIALS"' does not satisfy the constraint '"DETAILS" \| "SUMMARY"'` | This step name does not exist, or not in every process you listed | Pick one of the names in the message |
| `Property 'maxStudents' does not exist on type 'LookupSignals<...'` | Your step does not require this lookup, or only some of your processes do | Add it to `requiredLookups`, or check with `in` first |
| `Type '["coursez"]' is not assignable to ... RequiredLookups<"courses" \| ...>` | A lookup name in `requiredLookups` is misspelled | Use one of the names in the message |
| `Type 'typeof CourseDetails' is not assignable to type 'Type<StepComponent<...'` | The component is attached to the wrong step, does not support all the process types, or does not extend `processStep` | Compare its `processStep<...>` line with `withComponents` |
| `Type '...' is not assignable to type 'GroupOnEnterHook<...'` | A hook could return a different process type than it received | Write it as `<P extends ...>(process: P): Promise<P>` |
| `Expected 1 arguments, but got 0`, on the `processStep` line | Usually: the same lookup has a different type in each process. Also: more than one step name | Hover over `processStep` to see the reason |
| `Argument of type '{ holiday: ...' is not assignable`, in `app.config.ts` | The registry misses a process type, or has the wrong builder for one | Check `app.processes.ts` |
| `'course' implicitly has type 'any' because it ... is referenced directly or indirectly in its own initializer` | A circle. Something in the definition depends on the definition's own type | See the three causes below |

**The three causes of a circle:**

1. A `component` inside the definition. Attach it with `withComponents`.
2. An inline hook that returns something calculated from a lookup. Move it to a function with a declared
   return type, as in Lesson 5.
3. A builder that is not a named `const`. Write `export const courseBuilder = ...`, not `export default`, and
   do not call `withComponents` inside the registry.

> **Many errors at once?** The registry, the config and the component depend on each other, so one mistake
> can show up in several files. Look at the config file first. Fixing the real mistake removes the rest.

## Moving old code

| Before | Now |
|---|---|
| `fakes.builder<P>()((type) => ({ ... }))` | `defineProcess<P>()((type) => ({ ... }))` |
| `fakes.config('type', () => ({ ... }))` | `defineProcess<P>()(() => ({ ... }))` |
| `steps: [{ name: 'DETAILS', label: 'Details' }]` | `steps: { DETAILS: { label: 'Details' } }` |
| `component: CourseDetails` in the step | `withComponents({ DETAILS: CourseDetails })` |
| `export const courseConfig = builder('course')` | `export const courseBuilder = ...withComponents({ ... })` |
| `withConfigs({ ... })` with the list inside | `processRegistry` in `app.processes.ts`, and `withConfigs<Mapper>(processRegistry)` |
| `class CourseDetails { ... }` | `class CourseDetails extends processStep<P, 'DETAILS'>() { ... }` |
| `getLookup(courseConfig, 'courses')` in a component | `this.injectActiveLookups().courses` |
| `getLookup(courseConfig, 'courses')` in a hook | `injectLookups<P>().courses` |
| `imsForm<P>(schema)` in a step component | `this.imsForm(schema)` |
| `withLookupOptions(path.course, courseConfig, 'courses', mapping)` | `withOptions(path.course, this.lookups.courses, mapping)` |

## Checklist for a new process

1. Add the model, and add it to the mapper.
2. Write the definition with `defineProcess`: lookups, steps, and what each step requires.
3. Add a line to `processRegistry` for each process type.
4. Write each step component with `extends processStep<P, 'STEP'>()`.
5. Attach the components with `withComponents`, and export the result as a named `const`.
6. Build. If it compiles, the steps, lookups and components fit together.
