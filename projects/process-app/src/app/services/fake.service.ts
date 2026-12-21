import { Service } from "@angular/core";
import { FakeModels } from "@fake-models";
import { Promises } from '@common/utils';
import { ACCOMMODATION_TYPES, HOLIDAY_ACTIVITIES, TRANSPORT_TYPES, VACATION_TYPES } from '../../mock-data/holiday-lookups';

@Service()
export class FakeService {
    async getDays(process: FakeModels.AnyHolidayProcess) {
        await Promises.delay(200, 'Fetching days...');
        return [
            {day: 2, name: 'Monday'},
            {day: 3, name: 'Tuesday'},
            {day: 4, name: 'Wednesday'},
            {day: 5, name: 'Thursday'},
            {day: 6, name: 'Friday'},
            {day: 7, name: 'Saturday'},
            {day: 1, name: 'Sunday'}
        ];
    }

    async getPrimes(process: FakeModels.AnyHolidayProcess) {
        await Promises.delay(200, 'Fetching primes...');
        return [2, 3, 5, 7, 11, 13, 17];
    }

    async getCulturalActivities(process: FakeModels.AnyHolidayProcess) {
        await Promises.delay(200, 'Fetching cultural activities...');
        return ['Museum', 'Theater', 'Concert', 'Exhibition'];
    }

    async getAccommodationTypes() {
        await Promises.delay(200, 'Fetching accommodation types...');
        return ACCOMMODATION_TYPES;
    }

    async getVacationTypes() {
        await Promises.delay(200, 'Fetching vacation types...');
        return VACATION_TYPES;
    }

    async getHolidayActivities() {
        await Promises.delay(200, 'Fetching holiday activities...');
        return HOLIDAY_ACTIVITIES;
    }

    async getTransportTypes() {
        await Promises.delay(200, 'Fetching transport types...');
        return TRANSPORT_TYPES;
    }
}
