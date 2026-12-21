import { Component, computed } from '@angular/core';
import { FormField, FormRoot } from '@angular/forms/signals';
import { FakeModels } from '@fake-models';
import { Checkbox, DateInput, FieldWrapper, getLookup, imsForm, NumberInput, Select, TextArea, TextInput } from '@infra';
import { holidayConfig } from '../../config';

@Component({
  selector: 'app-holiday-entry',
  imports: [FormRoot, FormField, Checkbox, DateInput, FieldWrapper, NumberInput, Select, TextArea, TextInput],
  templateUrl: './holiday-entry.html',
  styleUrl: './holiday-entry.scss',
})
export class HolidayEntry {
  readonly processForm = imsForm<FakeModels.AnyHolidayProcess>();
  readonly accommodationTypes = getLookup(holidayConfig, 'accommodationTypes');
  readonly transportTypes = getLookup(holidayConfig, 'transportTypes');
  readonly vacationTypes = getLookup(holidayConfig, 'vacationTypes');
  readonly accommodationOptions = computed(() =>
    this.accommodationTypes().map((option) => ({ value: option, label: option.value })),
  );
  readonly transportOptions = computed(() =>
    this.transportTypes().map((option) => ({ value: option, label: option.value })),
  );
}
