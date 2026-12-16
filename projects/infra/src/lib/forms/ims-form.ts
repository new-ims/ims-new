import { Model } from "@common/models";
import { injectProcessStore } from "../stores";
import { linkedSignal } from "@angular/core";
import { form } from "@angular/forms/signals";

export function imsForm<P extends Model.BaseProcess = Model.BaseProcess>() {
    const processStore = injectProcessStore<P>();
    const writeable = linkedSignal(processStore.process, {
        set: (value) => {
            processStore.updateProcess(value);
        }
    });

    const processForm = form(writeable);

    return processForm;
}