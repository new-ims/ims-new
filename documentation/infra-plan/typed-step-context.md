# Typed process-step context: implementation plan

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
