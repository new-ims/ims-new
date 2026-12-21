import { FakeModels } from '@fake-models';

export const MOCK_PROCESSES: FakeModels.FakeMapper[] = [
  {
    processType: 'holiday',
    '@class': 'HolidayProcess',
    processKey: 'ho000001',
    creationDate: 1704067200000,
    vacationType: 'leisure',
    preferredActivity: { code: 101, value: 'בילוי בחוף' },
    destination: 'Barcelona',
    accommodationType: { code: 1, value: 'בית מלון' },
    transportType: { code: 1, value: 'טיסה' },
    bookingDeadline: 1714521600000,
    estimatedBudget: 2500,
    datesFlexible: true,
    additionalNotes: 'Prefer accommodation near the beach.',
    taskName: 'CLERK',
    stepName: 'SCHEDULE',
    step: 1,
    selectedTab: 'SCHEDULE',
    insuredVerified: true,
    module: 'TOOLS',
    company: 'MIGDAL',
    insured: {
      identity: 123456789
    },
    isInThePast: false,
    wasEntered: false, 
    injuryTypes: [],
    policies: [
      {
        maxDays: 20,
        carryOverDays: 5,
        claims: [
          {
            startDate: 1717200000000,
            endDate: 1717977600000,
            wasStarted: true,
            holidayBalance: 10,
            maxHolidayBudget: 6000
          }, 
          {
            startDate: 1719792000000,
            endDate: 1720137600000,
            wasStarted: false,
            holidayBalance: 10,
            maxHolidayBudget: 6000
          },
          {
            startDate: 1723420800000,
            endDate: 1723766400000,
            wasStarted: false,
            holidayBalance: 10,
            maxHolidayBudget: 6000
          }
        ]
      },
      {
        maxDays: 25,
        carryOverDays: 7,
        claims: [
          {
            startDate: 1705190400000,
            endDate: 1705536000000,
            wasStarted: true,
            holidayBalance: 10,
            maxHolidayBudget: 6000
          },
          {
            startDate: 1713657600000,
            endDate: 1714003200000,
            wasStarted: true,
            holidayBalance: 10,
            maxHolidayBudget: 6000
          },
          {
            startDate: 1725753600000,
            endDate: 1726099200000,
            wasStarted: false,
            holidayBalance: 10,
            maxHolidayBudget: 6000
          }
        ]
      },
      {
        maxDays: 18,
        carryOverDays: 4,
        claims: [
          {
            startDate: 1707091200000,
            endDate: 1707264000000,
            wasStarted: true,
            holidayBalance: 10,
            maxHolidayBudget: 6000
          },
          {
            startDate: 1716076800000,
            endDate: 1716422400000,
            wasStarted: true,
            holidayBalance: 10,
            maxHolidayBudget: 6000
          },
          {
            startDate: 1730592000000,
            endDate: 1731024000000,
            wasStarted: false,
            holidayBalance: 10,
            maxHolidayBudget: 6000
          }
        ]
      }
    ]
  },
  {
    processType: 'holiday',
    '@class': 'HolidayProcess',
    processKey: 'ho000002',
    creationDate: 1709251200000,
    vacationType: 'adventure',
    preferredActivity: { code: 201, value: 'טיול רגלי' },
    destination: 'Swiss Alps',
    accommodationType: { code: 3, value: 'קמפינג' },
    transportType: { code: 2, value: 'רכבת' },
    bookingDeadline: null,
    estimatedBudget: 1800,
    datesFlexible: false,
    additionalNotes: 'Plan hiking routes in advance.',
    taskName: 'CANCELED',
    stepName: 'ENTER',
    step: 2,
    selectedTab: 'ENTER',
    insuredVerified: true,
    module: 'TOOLS',
    company: 'MIGDAL',
    insured: {
      identity: 987654321
    },
    isInThePast: false,
    wasEntered: false,
    injuryTypes: [],
    policies: [
      {
        maxDays: 15,
        carryOverDays: 3,
        claims: [
          {
            startDate: 1710028800000,
            endDate: 1710374400000,
            wasStarted: true,
            holidayBalance: 10,
            maxHolidayBudget: 6000
          }
        ]
      }
    ]
  },
  {
    processType: 'holiday',
    '@class': 'HolidayProcess',
    processKey: 'ho000003',
    creationDate: 1725926400000,
    vacationType: 'business',
    preferredActivity: { code: 401, value: 'כנס מקצועי' },
    destination: 'London',
    accommodationType: { code: 2, value: 'דירה' },
    transportType: { code: 1, value: 'טיסה' },
    bookingDeadline: 1726185600000,
    estimatedBudget: 3200,
    datesFlexible: false,
    additionalNotes: 'Accommodation should be close to the conference venue.',
    taskName: 'APPROVAL',
    stepName: 'APPROVAL_AUTHORITY',
    module: 'TOOLS',
    company: 'MIGDAL',
    insured: {
      identity: 123456789
    },
    selectedTab: 'APPROVAL_AUTHORITY',
    step: 3,
    insuredVerified: false, 
    isInThePast: false,
    wasEntered: false,
    injuryTypes: [],
    policies: [
      {
        maxDays: 25,
        carryOverDays: 7,
        claims: [
          {
            startDate: 1726358400000,
            endDate: 1726790400000,
            wasStarted: false,
            holidayBalance: 10,
            maxHolidayBudget: 6000
          },
          {
            startDate: 1733011200000,
            endDate: 1733184000000,
            wasStarted: false,
            holidayBalance: 10,
            maxHolidayBudget: 6000
          }
        ]
      }
    ]
  },
  {
    processType: 'radiant-health',
    '@class': 'RadiantHealthProcess',
    processKey: 'rh000010',
    degreeOfHealth: 92,
    taskName: 'APPROVAL',
    stepName: 'request',
    step: 1,
    selectedTab: 'request',
    insuredVerified: false, 
    module: 'TOOLS',
    company: 'MIGDAL',
    insured: {
      identity: 123456789
    }
  },
  {
    processType: 'radiant-health',
    '@class': 'RadiantHealthProcess',
    processKey: 'rh000002',
    degreeOfHealth: 76,
    taskName: 'APPROVAL',
    stepName: 'request',
    step: 1,
    selectedTab: 'request',
    insuredVerified: false,
    module: 'TOOLS',
    company: 'MIGDAL',
    insured: {
      identity: 123456789
    }
  },
  {
    '@class': 'RadiantHealthProcess',
    processType: 'radiant-health',
    processKey: 'rh000012',
    degreeOfHealth: 58,
    taskName: 'APPROVAL',
    stepName: 'tasks-synchronize',
    step: 1,
    selectedTab: 'tasks-synchronize',
    insuredVerified: false,
    module: 'TOOLS',
    company: 'MIGDAL',
    insured: {
      identity: 123456789
    }
  },
];
