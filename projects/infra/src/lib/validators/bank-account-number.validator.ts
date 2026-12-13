import { inject, resource } from '@angular/core';
import {
  LogicFn,
  PathKind,
  SchemaPath,
  SchemaPathRules,
  validate,
  validateAsync,
} from '@angular/forms/signals';
import { Model } from '@common/models';

const INT_MAX = 2147483647;
const ASYNC_DEBOUNCE_MS = 300;

export const BANK_ACCOUNT_ERROR_KINDS = {
  invalid: 'bankAccountInvalid',
  failed: 'bankAccountFailed',
  notFound: 'bankAccountNotFound',
  requestFailed: 'bankAccountRequestFailed',
} as const;

export interface BankAccountOutput {
  readonly existingAccount: boolean;
  readonly failed: boolean;
  readonly messages: Message[];
  readonly resultDesc: string;
}

export interface Message {
  readonly message: string;
}

export function validateAccount(params: Model.BankAccount): Promise<BankAccountOutput> {
    const bankAccountOutput = {
      existingAccount: true, 
      failed: false, 
      messages: [{message: ''}],
      resultDesc: ''
    }
    return Promise.resolve(bankAccountOutput);
}

export function validateBankAccountNumber(
  accountPath: SchemaPath<Model.BankAccount>,
  isToValidate: boolean | LogicFn<Model.BankAccount, boolean> = true,
) {
//   const api = inject(ApiService);
    
  validate(accountPath, (ctx) => {
    const shouldValidate = typeof isToValidate === "boolean" ? isToValidate : isToValidate(ctx);
    if (!shouldValidate) return null;
    const bankAccount = ctx.value();

    if (Number(bankAccount.accountNumber) > INT_MAX) {
      return { kind: BANK_ACCOUNT_ERROR_KINDS.invalid };
    }
    return null;
  });

  validateAsync(accountPath, {
    debounce: ASYNC_DEBOUNCE_MS,
    when: typeof isToValidate === 'boolean' ? () => isToValidate : isToValidate,
    params: (ctx): Model.BankAccount | undefined => {
      const bankAccount = ctx.value();
      const bank = bankAccount.bank;
      const branch = bankAccount.branch;
      if (!bankAccount || !bank || !branch) return undefined;
      return { bank, branch, accountNumber: bankAccount.accountNumber };
    },
    factory: (params) =>
      resource({
        params,
        loader: ({ params: payload }) => validateAccount(payload),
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
