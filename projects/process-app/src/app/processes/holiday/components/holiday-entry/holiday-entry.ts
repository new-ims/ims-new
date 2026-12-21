import { Component, computed } from '@angular/core';
import { FormField, FormRoot } from '@angular/forms/signals';
import { FakeModels } from '@fake-models';
import { Checkbox, DateInput, FieldWrapper, getLookup, imsForm, NumberInput, Select, TextArea, TextInput, withOptions } from '@infra';
import { holidayConfig } from '../../config';

@Component({
  selector: 'app-holiday-entry',
  imports: [FormRoot, FormField, Checkbox, DateInput, FieldWrapper, NumberInput, Select, TextArea, TextInput],
  templateUrl: './holiday-entry.html',
  styleUrl: './holiday-entry.scss',
})
export class HolidayEntry {
  readonly accommodationTypes = getLookup(holidayConfig, 'accommodationTypes');
  readonly transportTypes = getLookup(holidayConfig, 'transportTypes');
  readonly vacationTypes = getLookup(holidayConfig, 'vacationTypes');
  readonly accommodationOptions = computed(() =>
    this.accommodationTypes().map((option) => ({ value: option, label: option.value })),
  );
  readonly transportOptions = computed(() =>
    this.transportTypes().map((option) => ({ value: option, label: option.value })),
  );
  readonly processForm = imsForm<FakeModels.AnyHolidayProcess>((path) => {
    withOptions(path.vacationType, () => this.vacationTypes());
    withOptions(path.accommodationType, () => this.accommodationOptions());
    withOptions(path.transportType, () => this.transportOptions());
  });
}
