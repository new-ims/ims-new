import { Service } from '@angular/core';
import { FakeModels } from '@fake-models';
import { Promises } from '@common/utils';
import { MOCK_PROCESSES } from '../../mock-data/processes';
import type { InfraAdapterBase } from '@infra';
import { Adapter } from '@common/adapter';

@Service()
export class InfraAdapterService implements InfraAdapterBase<FakeModels.FakeMapper> {
  async login(input: Adapter.LoginInput): Promise<Adapter.LoginOutput<FakeModels.FakeMapper>> {
    await Promises.delay(200, 'Simulating login network delay');
    const processes = MOCK_PROCESSES;
    const key = input.params['key'];
    const process = processes.find((p) => p.processKey.includes(key)) ?? processes[0];
    const processDisabled = process.taskName === 'COMPLETED' || process.taskName === 'CANCELED';
    return {
      processKey: process.processKey,
      processType: process.processType,
      processDisabled,
      isHistorical: process.taskName === 'COMPLETED' || process.taskName === 'CANCELED',
      userInfo: {
        displayName: 'רחוק ישראלי',
        isDoctor: process.processType === 'radiant-health',
        userId: 'user-123',
        loginResultCode: 0,
      },
    };
  }

  async getProcess(
    input: Adapter.GetProcessInput<FakeModels.FakeMapper>,
  ): Promise<Adapter.GetProcessOutput<FakeModels.FakeMapper>> {
    const process = MOCK_PROCESSES.find((p) => p.processType === input.processType && p.processKey === input.processKey);
    if (!process) {
      throw new Error(`Process not found for type: ${input.processType} and key: ${input.processKey}`);
    }

    await Promises.delay(200, 'Simulating get process network delay');
    return {
      process,
    };
  }
}
