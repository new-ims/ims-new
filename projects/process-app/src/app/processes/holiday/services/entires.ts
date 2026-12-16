import { FakeModels } from '@fake-models';
import { Promises } from '@common/utils';
import { getLookup } from '@infra';
import { holidayConfig } from '../config';

export async function onEnterHolidayStep(
  process: FakeModels.AnyHolidayProcess,
): Promise<FakeModels.AnyHolidayProcess> {
  getLookup(holidayConfig, 'days')();
  await Promises.delay(200, 'Entering holiday step');
  return { ...process, isInThePast: false };
}

export async function onEnterHolidayStep2<P extends FakeModels.AnyHolidayProcess>(process: P): Promise<P> {
  getLookup(holidayConfig, 'days')();
  await Promises.delay(200, 'Entering holiday step 2');
  return { ...process, isInThePast: false };
}
