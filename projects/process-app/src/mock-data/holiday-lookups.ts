import { Model } from '@common/models';
import { FakeModels } from '@fake-models';

export type VacationTypeOption = {
  value: FakeModels.VacationType;
  label: string;
};

export const VACATION_TYPES: readonly VacationTypeOption[] = [
  { value: 'leisure', label: 'נופש' },
  { value: 'adventure', label: 'הרפתקה' },
  { value: 'cultural', label: 'תרבות' },
  { value: 'business', label: 'עסקים' },
];

export type HolidayActivityLookup = {
  vacationType: FakeModels.VacationType;
  activity: Model.CodeValue;
};

export const HOLIDAY_ACTIVITIES: readonly HolidayActivityLookup[] = [
  { vacationType: 'leisure', activity: { code: 101, value: 'בילוי בחוף' } },
  { vacationType: 'leisure', activity: { code: 102, value: 'יום ספא' } },
  { vacationType: 'adventure', activity: { code: 201, value: 'טיול רגלי' } },
  { vacationType: 'adventure', activity: { code: 202, value: 'שיט קיאקים' } },
  { vacationType: 'cultural', activity: { code: 301, value: 'ביקור במוזיאון' } },
  { vacationType: 'cultural', activity: { code: 302, value: 'הצגת תיאטרון' } },
  { vacationType: 'business', activity: { code: 401, value: 'כנס מקצועי' } },
  { vacationType: 'business', activity: { code: 402, value: 'פגישת עסקים' } },
];

export const ACCOMMODATION_TYPES: readonly Model.CodeValue[] = [
  { code: 1, value: 'בית מלון' },
  { code: 2, value: 'דירה' },
  { code: 3, value: 'קמפינג' },
  { code: 4, value: 'אחר' },
];

export const TRANSPORT_TYPES: readonly Model.CodeValue[] = [
  { code: 1, value: 'טיסה' },
  { code: 2, value: 'רכבת' },
  { code: 3, value: 'רכב' },
  { code: 4, value: 'אחר' },
];
