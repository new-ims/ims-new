import { LogicFn, SchemaPathTree, validate } from "@angular/forms/signals";

export function identityNumberValidator(path: SchemaPathTree<number>,  isToValidate: boolean | LogicFn<number, boolean> = true) {
    validate(path, ctx => {
        const identityNumber = ctx.value();
        const shouldValidate = typeof isToValidate === "boolean" ? isToValidate : isToValidate(ctx);
        if (!shouldValidate) return null;
        const digits = identityNumber.toString()
        if (digits.length > 9) {
            return {
                kind: 'identity-number-invalid',
                message: 'Invalid identity number'
            };
        }
        const paddedNumbers = digits.padStart(9, '0');
        let sum = 0;
        for (let i = 0; i < paddedNumbers.length; i++) {
            const multiplied = +paddedNumbers[i] * ((i % 2) + 1);
            sum += Math.trunc(multiplied / 10) + (multiplied % 10);
        } 
        if (sum % 10 === 0) return null;
        return {
                kind: 'identity-number-invalid',
                message: 'Invalid identity number'
            };
    });

}