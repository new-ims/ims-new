import { SchemaPathTree, validate } from "@angular/forms/signals";
import { Model } from "@common/models";

export function requiredCodeValueFields(path: SchemaPathTree<Model.CodeValue>) {
    validate(path.value, ctx => {
        const code = ctx.valueOf(path.code);
        if (code === 0 || code === undefined || code === null) {
            return {
                kind: 'code-required',
                message: 'Code is required when value is provided'
            };
        }
        return null;
    });
    
}