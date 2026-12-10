import { Component, signal } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { MOCK_PROCESSES } from '../../../../../mock-data/processes';
import { identityNumberValidator } from '@infra';



@Component({
  selector: 'app-holiday-request',
  imports: [FormRoot, FormField,],
  templateUrl: './holiday-request.html',
  styleUrl: './holiday-request.scss',
})
export class HolidayRequest {
    readonly data = signal(MOCK_PROCESSES[0])
  readonly processForm = form(this.data, path => {
    identityNumberValidator(path.insured.identity);
  })
}
