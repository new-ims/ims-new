import { FakeModels } from '@fake-models';
import { Promises } from '@common/utils';
import { fakes } from '../../../../processes-models';

export async function onEnterHolidayStep<P extends FakeModels.AnyHolidayProcess>(process: P): Promise<P> {
  fakes.injectLookups<FakeModels.AnyHolidayProcess>().days();
  await Promises.delay(200, 'Entering holiday step');
  return { ...process, isInThePast: false };
}

export async function onEnterHolidayStep2<P extends FakeModels.AnyHolidayProcess>(process: P): Promise<P> {
  fakes.injectLookups<FakeModels.AnyHolidayProcess>().days();
  await Promises.delay(200, 'Entering holiday step 2');
  return { ...process, isInThePast: false };
}
