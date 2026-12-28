import { inject } from '@angular/core';
import { defineProcess } from '@infra';
import { fakes } from '../../../processes-models';
import { isRemoteUser } from '../../services/common-predicates';
import { FakeService } from '../../services/fake.service';
import { FakeModels } from '@fake-models';
import { Promises, updateMany, updateManyIf } from '@common/utils';
import { onEnterHolidayStep } from './services/entires';
import { HolidayRequest } from './components/holiday-request/holiday-request';
import { HolidayEntry } from './components/holiday-entry/holiday-entry';

// Everything except the step components, which derive their types from this object.
export const holiday = defineProcess<FakeModels.AnyHolidayProcess>()((processType) => ({
  processName: processType === 'holiday' ? 'Holiday Process' : 'Holiday Continuation Process',
  verifyInsured: true,
  onEnter: async (process) => {
    await Promises.delay(200, `Entering ${processType} process`);
    return {
      ...process,
      wasEntered: true,
    };
  },
  lookups: {
    days: {
      default: [],
      getter: (process) => inject(FakeService).getDays(process),
    },
    primes: {
      default: [],
      getter: (process) => inject(FakeService).getPrimes(process),
    },
    culturalActivities: {
      default: [],
      getter: (process) => inject(FakeService).getCulturalActivities(process),
    },
    accommodationTypes: {
      default: [],
      getter: () => inject(FakeService).getAccommodationTypes(),
    },
    vacationTypes: {
      default: [],
      getter: () => inject(FakeService).getVacationTypes(),
    },
    holidayActivities: {
      default: [],
      getter: () => inject(FakeService).getHolidayActivities(),
    },
    transportTypes: {
      default: [],
      getter: () => inject(FakeService).getTransportTypes(),
    },
  },
  steps: {
    ENTER: {
      label: 'כניסה',
      requiredLookups: ['vacationTypes', 'holidayActivities', 'accommodationTypes', 'transportTypes'],
      overrideIsEnabled: _ => [true, 'Enter step is always enabled'],
    },
    REQUEST: {
      label: 'טופס בקשה',
      requiredLookups: ['days'],
      overrideIsEnabled: (process) => [
        process.vacationType !== 'business',
        'vacation type must not be business',
      ],
    },
    SCHEDULE: {
      label: 'לוח זמנים',
      requiredLookups: ['days', { key: 'culturalActivities', timing: 'afterEnter' }],
      overrideReadonly: (process) => [
        process.vacationType === 'leisure',
        'vacation type must be leisure',
      ],
      onEnter: async (process) => {
        fakes.injectLookups<FakeModels.AnyHolidayProcess>().days();
        await Promises.delay(200, `Entering ${processType} schedule step`);

        let res = {
          ...process,
          isInThePast: true,
        };

        res = {
          ...res,
          policies: updateMany(process.policies, (po) => ({
            claims: updateManyIf(
              po.claims,
              (c) => c.startDate > Date.parse('2024-08-01'),
              (_) => ({ wasStarted: true }),
            ),
          })),
        };

        return res;
      },
    },
    'TASKS-SYNCHRONIZE': {
      label: 'סנכרון משימות',
      requiredLookups: ['days', 'primes'],
      overrideReadonly: (process) => [
        process.vacationType === 'adventure',
        'vacation type must be adventure',
      ],
      onEnter: async (process) => onEnterHolidayStep(process),
    },
    APPROVAL_AUTHORITY: {
      label: 'אישור',
    },
  },
  infos: [
    {
      id: 'INFO-1',
      label: 'מידע נוסף',
      overrideIsEnabled: (process) => [
        process.vacationType !== 'adventure',
        'vacation type must not be cultural',
      ],
      overrideIsVisible: (process) => [
        process.vacationType !== 'adventure',
        'vacation type must not be cultural',
      ],
    },
    {
      id: 'INFO-2',
      label: 'מידע נוסף 2',
      overrideIsEnabled: (p, l) => isRemoteUser(p, l),
    },
    {
      id: 'INFO-3',
      label: 'מידע נוסף 3',
      overrideIsEnabled: (p, l) => isRemoteUser(p, l),
    },
  ],
  overrideIsEnabled: (process) => [!process.isInThePast, 'Process must not be in the past'],
  overrideReadonly: (process) => {
    if (!process.isInThePast) return [true, 'Process must not be in the past'];
    if (process.vacationType === 'cultural') return [true, 'Vacation type is cultural'];
    return [false, 'Process must not be in the past or vacation type must be cultural'];
  },
}));

const holidayBuilder = holiday.withComponents({
  ENTER: HolidayEntry,
  REQUEST: HolidayRequest,
});

export const holidayConfig = holidayBuilder('holiday');
export const holidayContConfig = holidayBuilder('holiday-cont');
