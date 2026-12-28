import { processes } from '@infra';

/**
 * Every process the app can open, and the builder of its config. The infrastructure loads the builder
 * of the active process and calls it with the process type. Step components get their types from here.
 */
export const processRegistry = {
  'holiday': () => import('./processes/holiday/config').then((m) => m.holidayBuilder),
  'holiday-cont': () => import('./processes/holiday/config').then((m) => m.holidayBuilder),
  'radiant-health': () => import('./processes/radiant-health/config').then((m) => m.radiantHealthBuilder),
};

export const { processStep, injectLookups } = processes<typeof processRegistry>();
