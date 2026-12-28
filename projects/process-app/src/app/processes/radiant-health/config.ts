import type { FakeModels } from "@fake-models";
import { defineProcess } from "@infra";

const radiantHealth = defineProcess<FakeModels.RadiantHealthProcess>()(() => ({
    processName: 'Radiant Health Process',
    verifyInsured: false,
    lookups: {},
    steps: {},
    infos: []
}));

export const radiantHealthBuilder = radiantHealth.withComponents({});
