import { inject, Signal, untracked } from '@angular/core';
import type { Model } from '@common/models';
import { ConfigStore } from '../../stores/config/config.store';
import type { ProcessConfig } from '../configuration/config.model';
import type { ProcessLookups } from '../configuration/process-definition';
import { LookupsService } from './lookups.service';

type LookupSignalMap = Readonly<Record<string, Signal<unknown>>>;

/**
 * Builds an object with one signal per key. A lookup is only requested when its property is
 * accessed, exactly as if `getLookup` were called at that point.
 */
export function injectLookupSignals(
  config: ProcessConfig,
  keys: readonly string[],
): LookupSignalMap {
  const service = inject(LookupsService);
  return Object.defineProperties(
    {},
    Object.fromEntries(
      keys.map((key) => [
        key,
        {
          enumerable: true,
          // Requesting a lookup writes to the lookup cache, which is not allowed while a template
          // or a computed signal is being evaluated.
          get: () => untracked(() => service.getValue(config, key)),
        },
      ]),
    ),
  );
}

/** Injects signals for every lookup in the active config. Exposed as `processes().injectLookups`. */
export function injectProcessLookups<DEFS, P extends Model.BaseProcess>(): ProcessLookups<DEFS, P> {
  const config = untracked(inject(ConfigStore).config);
  if (!config) {
    throw new Error('Process lookups require an active config, but none was set.');
  }
  const signals = injectLookupSignals(config, Object.keys(config.lookups ?? {}));
  return signals as ProcessLookups<DEFS, P>;
}
