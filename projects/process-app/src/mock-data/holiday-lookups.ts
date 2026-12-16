import { Model } from '@common/models';
import { FakeModels } from '@fake-models';

export const VACATION_TYPES: readonly { value: FakeModels.VacationType; label: string }[] = [
  { value: 'leisure', label: 'נופש' },
  { value: 'adventure', label: 'הרפתקה' },
  { value: 'cultural', label: 'תרבות' },
  { value: 'business', label: 'עסקים' },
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
