## Loading lookups

Lookups are stored in a service cache. Before you use a lookup:

1. Make sure the lookup is loaded into the cache.
2. Get the lookup value from the cache.

### Load lookups for a step component

For a step component, list the required lookups in its entry in the process config (see [the infrastructure guide](infra-plan/infrastructure-guide.md#61-creating-a-config)):

```typescript
steps: {
  MY_STEP: { label: 'My step', requiredLookups: ['lookup1', 'lookup2'] },
}
```

> The available lookups are defined in the process lookup table. More details will be added later.

By default, the lookups are loaded before the enter step method runs.

For example, the holiday entry step requires `vacationTypes`, `accommodationTypes`,
and `transportTypes`. Vacation types contain a string value and display label;
the other two return `Model.CodeValue` entries with a numeric `code` and a display
`value`. Their corresponding process fields can also be `null`.

### Load a lookup after the enter step method

Sometimes, a lookup depends on data that is created during the enter step method. In this case, set its timing to `afterEnter`:

```typescript
requiredLookups: ['lookup1', { key: 'lookup2', timing: 'afterEnter' }];
```

In this example:

- `lookup1` is loaded before the enter step method.
- `lookup2` is loaded after the enter step method.

### Load lookups without a configuration file

Reusable components, pages, and other items may not have a configuration file. In this case, call `awaitLookups` directly:

```typescript
async function doSomething() {
  await awaitLookups(processConfig, ['lookup1', 'lookup2']);
}
```

The promise returned by `awaitLookups` resolves after all required lookups are loaded and stored in the cache.

If a lookup cannot be loaded, the promise rejects with the loading error.

## Getting lookup values

A step component gets a signal for each lookup its step requires from `this.injectActiveLookups()`:

```typescript
readonly lookups = this.injectActiveLookups();
// this.lookups.lookup1: Signal<Lookup1Type>
```

Hooks and services can read any lookup of the active process with `injectLookups` from `app.processes.ts`, without importing a config:

```typescript
injectLookups<FakeModels.AnyHolidayProcess>().days();
```

In both cases a lookup starts loading when its property is accessed, not when the object is created or its keys are listed.

If you have a specific config, use the `getLookup` function. It also returns a `Signal<T>`:

```typescript
getLookup(config, 'lookup1'): Signal<Lookup1Type>
```

Make sure the lookup is loaded before you read the signal. If it is not loaded, the signal returns the lookup's default value. The signal updates when the lookup data is available.
