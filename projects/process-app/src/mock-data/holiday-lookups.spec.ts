import { describe, expect, it } from 'vitest';
import { ACCOMMODATION_TYPES, TRANSPORT_TYPES } from './holiday-lookups';
import { MOCK_PROCESSES } from './processes';

describe('holiday lookup data', () => {
  it('contains the selected values in each holiday process', () => {
    const holidays = MOCK_PROCESSES.filter((process) => process.processType === 'holiday');
    expect(holidays.length).toBeGreaterThan(0);

    for (const holiday of holidays) {
      if (holiday.accommodationType !== null) {
        expect(ACCOMMODATION_TYPES).toContainEqual(holiday.accommodationType);
      }
      if (holiday.transportType !== null) {
        expect(TRANSPORT_TYPES).toContainEqual(holiday.transportType);
      }
    }
  });

  it.each([{ options: ACCOMMODATION_TYPES }, { options: TRANSPORT_TYPES }])('has unique codes', ({ options }) => {
    expect(options.length).toBeGreaterThan(0);
    expect(new Set(options.map((option) => option.code)).size).toBe(options.length);
  });

  it.each([{ options: ACCOMMODATION_TYPES }, { options: TRANSPORT_TYPES }])('uses Hebrew display values', ({ options }) => {
    for (const option of options) {
      expect(option.value).toMatch(/^[\u0590-\u05ff\s]+$/);
    }
  });
});
