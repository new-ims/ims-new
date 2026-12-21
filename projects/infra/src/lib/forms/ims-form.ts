import { Model } from "@common/models";
import { injectProcessStore } from "../stores";
import { linkedSignal } from "@angular/core";
import { form, SchemaOrSchemaFn } from "@angular/forms/signals";

export function imsForm<P extends Model.BaseProcess = Model.BaseProcess>(schema?: SchemaOrSchemaFn<P>) {
    const processStore = injectProcessStore<P>();
    const writeable = linkedSignal(processStore.process, {
        set: (value) => {
            processStore.updateProcess(value);
        }
    });

    const processForm = schema ? form(writeable, schema) : form(writeable);

    return processForm;
}



// 1. How to express what changed
// 2. How to describe the changes in the result


/*

source {x: 10, y: 20}
form changes: {x: 15, y: 20}

user says: when x changes, y should be always 10 above it
{
    trigger: (p: Process) => p.arry.length
    result: (p: Draft<Process>) => void
}

*/


/*
    1. Controls + Field Wrapper
    2. Layouts
    3. Schema
    4. Writebacks
    5. Effects
*/