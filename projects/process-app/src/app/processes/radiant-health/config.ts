import type { FakeModels } from "@fake-models";
import { defineProcess } from "@infra";

export const radiantHealth = defineProcess<FakeModels.RadiantHealthProcess>()(() => ({
    processName: 'Radiant Health Process',
    verifyInsured: false,
    lookups: {},
    steps: {},
    infos: []
}));

export const radiantHealthConfig = radiantHealth.withComponents({})('radiant-health');
