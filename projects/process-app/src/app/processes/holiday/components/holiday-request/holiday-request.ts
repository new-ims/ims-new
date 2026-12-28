import { Component, signal } from '@angular/core';
import { applyEach, form, FormField, FormRoot, min, minLength, required } from '@angular/forms/signals';
import { MOCK_PROCESSES } from '../../../../../mock-data/processes';
import {
  identityNumberValidator,
  validateDateRange,
  validateMaxCurrency,
  validateMaxTotal,
  validateNotZero,
} from '@infra';
import { FakeModels } from '@fake-models';
import { processStep } from '../../../../../processes-models';



@Component({
  selector: 'app-holiday-request',
  imports: [FormRoot, FormField,],
  templateUrl: './holiday-request.html',
  styleUrl: './holiday-request.scss',
})
export class HolidayRequest extends processStep<FakeModels.AnyHolidayProcess, 'REQUEST'>() {
  readonly data = signal(MOCK_PROCESSES[0] as FakeModels.HolidayProcess)
  readonly processForm = form(this.data, path => {
    identityNumberValidator(path.insured.identity),
    required(path.creationDate, {message: 'Creation Date is required'}),
    min(path.creationDate, 1796860800000 , {message: 'Creation Date needs to be differenf than todays date'}),
    minLength(path.injuryTypes, 1, {message: 'injury Types is required'}),
    applyEach(path.policies, policyPath => {
      validateNotZero(policyPath.carryOverDays)
      applyEach(policyPath.claims, claimPath => {
        validateMaxTotal(
          claimPath.holidayBalance,
          path.policies,
          policy => policy.claims.reduce((total, claim) => total + claim.holidayBalance, 0),
          500,
        )
        validateDateRange(
          claimPath,
          {
            startKey: 'startDate',
            endKey: 'endDate',
          }
        )
        validateMaxCurrency(
          claimPath.holidayBalance,
          ctx => ctx.valueOf(claimPath.maxHolidayBudget),
          'Holiday balance cannot exceed the maximum budget.',
        )
      })
    })
  })
}
