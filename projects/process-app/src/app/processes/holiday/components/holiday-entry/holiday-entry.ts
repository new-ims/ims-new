import { Component } from '@angular/core';
import { FormField, FormRoot } from '@angular/forms/signals';
import { FakeModels } from '@fake-models';
import { Checkbox, codeValueOptions, DateInput, FieldWrapper, NumberInput, Select, TextArea, TextInput, withOptions } from '@infra';
import type { HolidayActivityLookup } from '../../../../../mock-data/holiday-lookups';
import { processStep } from '../../../../../processes-models';

function activitiesOfType(activities: readonly HolidayActivityLookup[], vacationType: FakeModels.VacationType) {
  return activities.filter((item) => item.vacationType === vacationType).map((item) => item.activity);
}

@Component({
  selector: 'app-holiday-entry',
  imports: [FormRoot, FormField, Checkbox, DateInput, FieldWrapper, NumberInput, Select, TextArea, TextInput],
  templateUrl: './holiday-entry.html',
  styleUrl: './holiday-entry.scss',
})
export class HolidayEntry extends processStep<FakeModels.AnyHolidayProcess, 'ENTER'>() {
  readonly lookups = this.injectActiveLookups();
  readonly config = this.injectActiveConfig();

  readonly processForm = this.imsForm((path) => {
    withOptions(path.vacationType, this.lookups.vacationTypes);
    withOptions(
      path.preferredActivity,
      (ctx) => activitiesOfType(this.lookups.holidayActivities(), ctx.valueOf(path.vacationType)),
      codeValueOptions,
    );
    withOptions(path.accommodationType, this.lookups.accommodationTypes, codeValueOptions);
    withOptions(path.transportType, this.lookups.transportTypes, codeValueOptions);
  });
}
