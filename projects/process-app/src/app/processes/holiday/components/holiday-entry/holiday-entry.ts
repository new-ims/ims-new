import { Component } from '@angular/core';
import { FormField, FormRoot } from '@angular/forms/signals';
import { FakeModels } from '@fake-models';
import { Checkbox, codeValueOptions, DateInput, FieldWrapper, getLookup, imsForm, NumberInput, Select, TextArea, TextInput, withLookupOptions, withOptions } from '@infra';
import type { HolidayActivityLookup } from '../../../../../mock-data/holiday-lookups';
import { holidayConfig } from '../../config';

function activitiesOfType(activities: readonly HolidayActivityLookup[], vacationType: FakeModels.VacationType) {
  return activities.filter((item) => item.vacationType === vacationType).map((item) => item.activity);
}

@Component({
  selector: 'app-holiday-entry',
  imports: [FormRoot, FormField, Checkbox, DateInput, FieldWrapper, NumberInput, Select, TextArea, TextInput],
  templateUrl: './holiday-entry.html',
  styleUrl: './holiday-entry.scss',
})
export class HolidayEntry {
  

  readonly holidayActivities = getLookup(holidayConfig, 'holidayActivities');
  readonly processForm = imsForm<FakeModels.AnyHolidayProcess>((path) => {
    withLookupOptions(path.vacationType, holidayConfig, 'vacationTypes');
    withOptions(
      path.preferredActivity,
      (ctx) => activitiesOfType(this.holidayActivities(), ctx.valueOf(path.vacationType)),
      codeValueOptions,
    );
    withLookupOptions(path.accommodationType, holidayConfig, 'accommodationTypes', codeValueOptions);
    withLookupOptions(path.transportType, holidayConfig, 'transportTypes', codeValueOptions);
  });
}

