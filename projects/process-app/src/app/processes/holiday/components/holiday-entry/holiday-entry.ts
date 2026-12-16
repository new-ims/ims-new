import { Component } from '@angular/core';
import { FakeModels } from '@fake-models';
import { imsForm } from '@infra';

@Component({
  selector: 'app-holiday-entry',
  imports: [],
  templateUrl: './holiday-entry.html',
  styleUrl: './holiday-entry.scss',
})
export class HolidayEntry {
  readonly processForm = imsForm<FakeModels.AnyHolidayProcess>();
}
