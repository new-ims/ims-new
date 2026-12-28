import type { FakeModels } from "@fake-models";
import { processes } from "@infra";
// Type-only, so that configs stay in their lazy-loaded chunks.
import type { holiday } from "./app/processes/holiday/config";
import type { radiantHealth } from "./app/processes/radiant-health/config";

export type FakeDefinitions = {
    readonly 'holiday': typeof holiday;
    readonly 'holiday-cont': typeof holiday;
    readonly 'radiant-health': typeof radiantHealth;
};

export const fakes = processes<FakeModels.FakeMapper, FakeDefinitions>();

export const processStep = fakes.processStep;
