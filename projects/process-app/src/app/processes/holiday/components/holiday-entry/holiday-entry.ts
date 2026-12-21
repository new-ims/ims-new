import { Component } from '@angular/core';
import { FormField, FormRoot } from '@angular/forms/signals';
import { FakeModels } from '@fake-models';
import { Checkbox, codeValueOptions, DateInput, FieldWrapper, imsForm, NumberInput, Select, TextArea, TextInput, withLookupOptions } from '@infra';
import { holidayConfig } from '../../config';

@Component({
  selector: 'app-holiday-entry',
  imports: [FormRoot, FormField, Checkbox, DateInput, FieldWrapper, NumberInput, Select, TextArea, TextInput],
  templateUrl: './holiday-entry.html',
  styleUrl: './holiday-entry.scss',
})
export class HolidayEntry {
  readonly processForm = imsForm<FakeModels.AnyHolidayProcess>((path) => {
    withLookupOptions(path.vacationType, holidayConfig, 'vacationTypes');
    withLookupOptions(path.accommodationType, holidayConfig, 'accommodationTypes', codeValueOptions);
    withLookupOptions(path.transportType, holidayConfig, 'transportTypes', codeValueOptions);
  });
}
