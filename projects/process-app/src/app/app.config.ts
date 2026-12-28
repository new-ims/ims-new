import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import type { FakeModels } from '@fake-models';
import { provideInfra, withAdapter, withConfigs } from '@infra';
import { processRegistry } from './app.processes';
import { InfraAdapterService } from './services/infra-adapter.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(), 
    provideInfra(
      withAdapter(InfraAdapterService), 
      withConfigs<FakeModels.FakeMapper>(processRegistry)
    ),
  ],
};
