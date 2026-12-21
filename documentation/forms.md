# Visual Aspects

## Components
1. Section Expander

## Layouts
1. Rows and Columns
2. Table for Form Arrays
3. Table with Expander rows
4. Modal Dialog
   

# Controls
1. Free Text Field
2. Selection dropdown
3. Date Picker
4. Long Text (possibly with remark)
5. check box field
6. single auto complete
7. multi auto complete

## Shared Signal Forms controls

The infra forms package exports `TextInput`, `TextArea`, `NumberInput`, `DateInput`,
`Checkbox`, and `Select`. Bind them with `[formField]` and use `FieldWrapper`
to provide a label:

```html
<ims-field-wrapper label="יעד">
  <ims-text-input [formField]="processForm.destination" />
</ims-field-wrapper>
```

For checkboxes, set `[inline]="true"` to place the control beside its label.
Define `Select` options in the field schema using `withOptions`. Each option has
`value` and `label` properties; values can be strings or `Model.CodeValue` objects.
`withOptions` accepts a readonly array or a reactive `LogicFn` that returns one.
A select without an options rule defaults to an empty list.
Set `emptyLabel` to allow a null selection. The
number and date controls use `number | null`, with empty input represented by
`null`. Dates are stored as UTC timestamps.

`imsForm<P>()` also accepts an Angular Signal Forms schema or schema function:

```typescript
readonly processForm = imsForm<HolidayProcess>((path) => {
  required(path.destination);
  withLookupOptions(path.vacationType, holidayConfig, 'vacationTypes');
});
```

`withLookupOptions` takes a process configuration and lookup key, and uses the
lookup reactively. The lookup must contain options with `value` and `label`
properties compatible with the field.

# Logical Aspects
We have certain situations that are currently handled by subscribing to value changes. we divide them into the following categories:

## Conditional Validation
Some fields have validators that depend on value of other fields. This will now be handled using schema functions with "when" clause

## Enable and Disable
Some fields need to be enabled or disabled based on the value of other fields. This will now be handled using schema functions with "when" clause as well.

## Field Writeback
In some cases, changing a specific value triggers changes in other values - this will be handled using linksedSignal to the source process, with a set function, on top of which, we will allow to set rules that locate specific changes and translate them to process updaters

## Field Writeback with conditional logic
In some cases, the writeback depends not only on the current value but also on how it relates to the previous value. 

## Field Writback with Asynchronous logic
Linked signal supports synchronous writeback but in some cases we have assyncronous side effects. In these cases we will not rely on the linkedSignal, instead we will trigger asynchronous operations, these can be:
1. API calls, that perhaps later add additional changes to the process
2. Modal Dialogs, where the user interacts with some data

