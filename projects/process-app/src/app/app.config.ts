import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import type { FakeModels } from '@fake-models';
import { provideInfra, withAdapter, withConfigs } from '@infra';
// Type-only: importing `fakes` here would move the forms code into the initial bundle.
import type { FakeDefinitions } from '../processes-models';
import { InfraAdapterService } from './services/infra-adapter.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(), 
    provideInfra(
      withAdapter(InfraAdapterService), 
      withConfigs<FakeModels.FakeMapper, FakeDefinitions>({
        'holiday': () => import('./processes/holiday/config').then(m => m.holidayConfig),
        'radiant-health': () => import('./processes/radiant-health/config').then(m => m.radiantHealthConfig), 
        'holiday-cont': () => import('./processes/holiday/config').then(m => m.holidayContConfig)
      })
    ),
  ],
};
