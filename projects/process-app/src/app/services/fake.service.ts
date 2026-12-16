import { Service } from "@angular/core";
import { FakeModels } from "@fake-models";
import { Promises } from '@common/utils';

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
}
