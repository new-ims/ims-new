import { inject, resource } from '@angular/core';
import {
  LogicFn,
  PathKind,
  SchemaPath,
  SchemaPathRules,
  validate,
  validateAsync,
} from '@angular/forms/signals';
import { ImsApiModels } from '@ims-api-models';
import { BankAccountApiService } from './bank-account-api.service';

const INT_MAX = 2147483647;
const ASYNC_DEBOUNCE_MS = 300;

export const BANK_ACCOUNT_ERROR_KINDS = {
  invalid: 'bankAccountInvalid',
  failed: 'bankAccountFailed',
  notFound: 'bankAccountNotFound',
  requestFailed: 'bankAccountRequestFailed',
} as const;

export interface BankAccountNumberPaths {
  readonly bankId: SchemaPath<number | null>;
  readonly branchId: SchemaPath<number | null>;
}

export interface BankAccountNumberOptions<TPathKind extends PathKind> {
  readonly when?: LogicFn<string, boolean, TPathKind>;
}

export function validateBankAccountNumber<TPathKind extends PathKind = PathKind.Root>(
  accountPath: SchemaPath<string, SchemaPathRules.Supported, TPathKind>,
  paths: BankAccountNumberPaths,
  options?: BankAccountNumberOptions<TPathKind>,
): void {
  const api = inject(BankAccountApiService);

  validate(accountPath, (ctx) => {
    if (options?.when && !options.when(ctx)) return null;
    const accountNumber = ctx.value();
    if (!accountNumber) return null;
    if (Number(accountNumber) > INT_MAX || !ctx.valueOf(paths.bankId) || !ctx.valueOf(paths.branchId)) {
      return { kind: BANK_ACCOUNT_ERROR_KINDS.invalid };
    }
    return null;
  });

  validateAsync(accountPath, {
    debounce: ASYNC_DEBOUNCE_MS,
    when: options?.when,
    params: (ctx): ImsApiModels.ValidateAccountInput | undefined => {
      const accountNumber = ctx.value();
      const bankId = ctx.valueOf(paths.bankId);
      const branchId = ctx.valueOf(paths.branchId);
      if (!accountNumber || !bankId || !branchId) return undefined;
      return { bankId, branchId, accountNumber };
    },
    factory: (params) =>
      resource({
        params,
        loader: ({ params: payload }) => api.validateAccount(payload),
      }),
    onSuccess: (result) => {
      if (result.failed) {
        const message = result.messages?.length > 0 ? result.messages.map((m) => m.message).join(', ') : result.resultDesc;
        return { kind: BANK_ACCOUNT_ERROR_KINDS.failed, message };
      }
      return result.existingAccount ? null : { kind: BANK_ACCOUNT_ERROR_KINDS.notFound };
    },
    onError: () => ({ kind: BANK_ACCOUNT_ERROR_KINDS.requestFailed }),
  });
}
