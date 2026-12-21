import  { Model } from '@common/models';

export type VacationType = 'leisure' | 'adventure' | 'cultural' | 'business';
export type AccommodationType = Model.CodeValue;
export type TransportType = Model.CodeValue;

export interface HolidayClaim {
    readonly startDate: number;
    readonly endDate: number;
    readonly wasStarted: boolean;
    readonly holidayBalance: number;
    readonly maxHolidayBudget: number;
}

export interface HolidayPolicy {
    readonly maxDays: number;
    readonly carryOverDays: number;
    readonly claims: readonly HolidayClaim[];
}

export interface HolidayProcessBase<T extends string> extends Model.BaseProcess<T> {
    readonly vacationType: VacationType;
    readonly preferredActivity: Model.CodeValue | null;
    readonly destination: string;
    readonly accommodationType: AccommodationType | null;
    readonly transportType: TransportType | null;
    readonly bookingDeadline: number | null;
    readonly estimatedBudget: number | null;
    readonly datesFlexible: boolean;
    readonly additionalNotes: string;
    readonly isInThePast: boolean;
    readonly wasEntered: boolean;
    readonly policies: readonly HolidayPolicy[];
    readonly creationDate: number;
    readonly injuryTypes: readonly string[];
}

export interface HolidayProcess extends HolidayProcessBase<'holiday'> {
    '@class': 'HolidayProcess'
}

export interface HolidayContProcess extends HolidayProcessBase<'holiday-cont'> {
    '@class': 'HolidayContProcess'
}

export type AnyHolidayProcess = HolidayProcess | HolidayContProcess;
export type AnyHolidayProcessKey = AnyHolidayProcess['processType'];
