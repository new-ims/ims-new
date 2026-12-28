import type { Type } from '@angular/core';
import type { Model } from '@common/models';
import type { AnyStepComponent } from '../../steps/step-context';
import { createProcessStep } from '../../steps/process-step';
import { injectProcessLookups } from '../lookups/lookup-signals';
import type { ProcessDefinition, ProcessDefinitionBody, StepDefinition } from './config.model';
import type { DefinitionsIn, LookupDefinitions, ProcessesIn } from './process-definition';

type AnyStepComponents = Readonly<Record<string, Type<AnyStepComponent> | undefined>>;
type AnyStepDefinitions = Readonly<Record<string, StepDefinition<Model.BaseProcess>>>;

/**
 * Declares everything about process `P` except the components of its steps. `P` may be a union of
 * process types that share a definition; the factory receives the type it is being called for.
 *
 * Usage: `defineProcess<P>()((processType) => ({ lookups, steps, ... }))`. The call is curried
 * because `P` must be given explicitly while the lookup types and step names are inferred.
 *
 * Components derive their types from the definition, so they are attached to it in a separate
 * statement: `definition.withComponents({ STEP: Component })`. The result builds the config of a
 * given process type.
 */
export function defineProcess<P extends Model.BaseProcess>() {
  return <Lookup extends LookupDefinitions<P>, const Steps extends object>(
    factory: (processType: Model.ProcessType<P>) => ProcessDefinitionBody<P, Lookup, Steps>,
  ): ProcessDefinition<P, Lookup, Steps> => {
    const withComponents =
      (components: AnyStepComponents) => (processType: Model.ProcessType<P>) => {
        const { steps, ...body } = factory(processType);
        return {
          ...body,
          processType,
          steps: Object.entries(steps as AnyStepDefinitions).map(([name, step]) => ({
            ...step,
            name,
            component: components[name],
          })),
        };
      };
    // The types of the definition exist only at compile time.
    return { withComponents } as unknown as ProcessDefinition<P, Lookup, Steps>;
  };
}

/**
 * Binds the step API to an application's process registry, which maps each process type to a lazy
 * loader of its config builder: `processes<typeof processRegistry>()`.
 */
export function processes<REGISTRY>() {
  type Processes = ProcessesIn<REGISTRY>;
  type Definitions = DefinitionsIn<REGISTRY>;

  return {
    /** Creates the base class of a step component: `extends processStep<P, S>()`. */
    processStep: createProcessStep<Processes, Definitions>(),
    /** Injects signals for all lookups of the active config, for use in hooks and services. */
    injectLookups: <P extends Processes>() => injectProcessLookups<Definitions, P>(),
  };
}
