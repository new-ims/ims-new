import { Model } from '@common/models';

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
