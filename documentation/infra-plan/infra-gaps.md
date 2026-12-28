# Infrastructure Gap Analysis: Ambulatory Claim Details (Step 1, "פרטי התביעה")

> **Purpose.** List everything the first screen needs that the new infrastructure does not provide yet, and decide **where each missing piece should live**: in the shared infrastructure (reusable by every process), in an IMS-wide shared layer, in a domain layer (health claims), or in the step itself.
>
> **Inputs.**
> - Requirements: [claim-details-spec.md](claim-details-spec/claim-details-spec.md) (cited as *spec §n*) and [claim-details-test-plan.md](claim-details-spec/claim-details-test-plan.md) (cited by its IDs: `TC-…`, `VR-…`, `SP-…`, `API-…`, `F-…`, `D-…`).
> - Current infrastructure: `projects/common`, `projects/infra`, `projects/ims-models`, `projects/ims-app`, as of 28/12/2026 (commit `8aa5e6a` plus the work in progress on the step). How the infrastructure works is described in [infrastructure-guide.md](infrastructure-guide.md) (cited as *guide §n*).
>
> **Method.** Every requirement in the spec and every expected result in the test plan was compared with the code. A gap is recorded when the requirement cannot be met with what exists, or can only be met by writing generic code inside the step. Code that is genuinely specific to this step is listed too ([§8](#8-step-local-work-not-infrastructure)), so it is clear what is *not* an infrastructure gap.

---

## Table of contents

1. [Summary](#1-summary)
2. [How to read the gap tables](#2-how-to-read-the-gap-tables)
3. [What the infrastructure already covers](#3-what-the-infrastructure-already-covers)
4. [UI/UX gaps](#4-uiux-gaps)
5. [Functional and architectural gaps](#5-functional-and-architectural-gaps)
6. [Model and contract gaps](#6-model-and-contract-gaps)
7. [Quality and verification gaps](#7-quality-and-verification-gaps)
8. [Step-local work (not infrastructure)](#8-step-local-work-not-infrastructure)
9. [Reuse map: where each piece should live](#9-reuse-map-where-each-piece-should-live)
10. [Proposed designs for the key infrastructure additions](#10-proposed-designs-for-the-key-infrastructure-additions)
11. [Recommended delivery order](#11-recommended-delivery-order)
12. [Decisions needed](#12-decisions-needed)
13. [Traceability](#13-traceability)

---

## 1. Summary

The infrastructure already provides the **frame** of the screen: bootstrapping, the process store as the single source of truth, step and info tabs with enable/read-only/visibility rules, step entry hooks, cached lookups, and a Signal Forms binding to the process with six basic controls. That is enough to render the claim-details form and keep it in sync with the process.

It does **not** yet provide most of what the screen *does*:

| Area | Headline gap | Blocks the step? |
|---|---|---|
| Step lifecycle | No step completion ("המשך"), no exit hook (screen capture on leaving). | **Yes** |
| User feedback | No messages viewer, no dialogs (info / warning / error / custom), no global busy with a label, no tooltips. | **Yes** |
| Change tracking | No way to tell a user edit from a programmatic one, no "first change" tracking, no field writeback rules. | **Yes** |
| Controls | No boolean radio, no autocomplete, no DD/MM/YYYY Hebrew date picker, no checkbox list, no field error display. | **Yes** |
| Layout and look | No panel / section / collapsible header / label-value grid / data table; no legacy theme tokens; no icons; tabs differ from the legacy look. | Yes for parity |
| Server traffic fidelity | Lookups are loaded once per page, but the legacy app reloads some on every entry; no HTTP error policy; no logger. | **Yes** (test plan §1.3) |
| Draft editing | Forms bind only to the live process; a modal that can be cancelled (contact person, close claim) needs a working copy. | **Yes** |
| Models | Nullable fields typed as non-nullable; missing fields; incomplete `TaskName`. | **Yes** |
| Verification | No HTTP recording/replay or fixture-driven adapter to run the test plan. | Yes for sign-off |

**Count of gaps by priority and tier** (details in §4–§7: 36 UI/UX, 40 functional/architectural, 6 model, 6 verification):

| Tier → / Priority ↓ | T1 infra | T2 IMS shared | T3 health domain | T4 decision | Total |
|---|---|---|---|---|---|
| P0 (blocks the step) | 26 | 5 | 1 | 0 | 32 |
| P1 (needed for parity) | 36 | 6 | 3 | 1 | 46 |
| P2 (later / polish) | 9 | 1 | 0 | 0 | 10 |
| **Total** | **71** | **12** | **4** | **1** | **88** |

A gap that has both an infrastructure part and an IMS part (for example the toolbar: a generic slot in the shell, IMS buttons inside it) is counted once, under its first tier. The per-tier breakdown of those gaps is in [§9](#9-reuse-map-where-each-piece-should-live).

The main conclusion is that **most of the missing work is reusable**. Only the event-list logic, the field list for change tracking, the applicant/contact rule and the layout of this particular form are specific to this step. Everything else (dialogs, messages, completion, exit hooks, change tracking, the new controls, the layouts, the HTTP policy, contact persons) will be needed by every following step and process. Build it once, in the right layer, before or while building this step.

---

## 2. How to read the gap tables

Each gap has an ID (`UX-…` for UI/UX, `FN-…` for functional/architectural, `MD-…` for models, `QA-…` for verification).

**Tier: where the piece should live**

| Tier | Location | What belongs there |
|---|---|---|
| **T1** | `projects/infra` (and `projects/common` for framework-free utilities) | Domain-agnostic building blocks any process app needs: controls, layouts, dialogs, messages, lifecycle, forms extensions, lookups. Must not know about claims, health or the IMS server. |
| **T2** | IMS shared layer: today `projects/ims-app/src/app/services` and `processes/shared`; recommended a dedicated folder or library | IMS server conventions (result codes, message format, URLs, auth headers), IMS-wide domain widgets (contact persons, insured header content, screen capture), IMS translations. |
| **T3** | Domain layer, e.g. `processes/claims/health/shared` | Pieces shared by the health-claim processes (ambulatory, surgery, HMO): the health summary header, the close-claim modal, the risk-model dialog. |
| **T4** | The step folder | Logic that only this screen has. See [§8](#8-step-local-work-not-infrastructure). |

**Priority**

| Priority | Meaning |
|---|---|
| **P0** | The step cannot pass its acceptance checklist (spec §17) or the test plan without it. |
| **P1** | Needed for full parity with the legacy screen; the step works without it but is visibly different or incomplete. |
| **P2** | Improvement, or needed only by later steps. |

**Size**: rough effort for a first production version: **S** ≈ up to 1 day, **M** ≈ 2–4 days, **L** ≈ a week or more. Sizes are indicative only.

**Today**: ✅ exists, ⚠️ partial, ❌ missing.

---

## 3. What the infrastructure already covers

These requirements need no new infrastructure. They are listed so nobody rebuilds them.

| Requirement | Provided by | Reference |
|---|---|---|
| Load the process, user and config at startup | `provideInfra`, `BootstrapService`, adapter | guide §5 |
| One process object as the source of truth; header follows form edits (TC-HDR-05) | `ProcessStore`, `imsForm` | guide §7, §12.1 |
| Step tabs in order, disabled after `stepName`, `alwaysEnabled` (spec §3, TC-TAB-01) | `stepsVm` index rule | guide §6.6 |
| `APPROVAL_AUTHORITY` visible only for APPROVAL/CANCELED/COMPLETED (spec §3, TC-RO-04) | built-in visibility rule | guide §6.6 |
| Disabled tab does not navigate and sends nothing (TC-TAB-03) | `lib-tab [disabled]` | guide §10.1 |
| Read-only rules: task not editable, `-95` at login, locked, completed, approval task (spec §10.1) | readonly precedence + `overrideReadonlyForAllTabs` in the ambulatory config | guide §6.6 |
| Step entry with lookups before/after the hook | `selectStep`, `requiredLookups`, `onEnter` | guide §8 |
| Session-cached lookups (API-05/06/07 within one page) | `LookupsService` | guide §9 |
| Selects bound to code or whole `CodeValue`, with an empty option and unlisted values | `ims-select`, `withOptions`, `codeValueOptions`, `codeValueCodeOptions` | guide §12.4 |
| Text, number, checkbox, text-area inputs | `ims-text-input`, `ims-number-input`, `ims-checkbox`, `ims-text-area` | guide §12.2 |
| Conditional required / hidden / disabled / read-only (CONT reopen reason, child count, final-decision lock) | Signal Forms schema rules | guide §12.3 |
| Immutable deep updates (claim-line date cleanup SP-03) | `mutate`, update helpers | guide §13 |
| Local async state with pending flag | `mutation()` | guide §11.5 |
| Resetting later steps after a tracked change (F-11: `step`, `stepName`, `selectedTab`) | `ProcessStore.setCurrentStep` | guide §7.2 |
| Per-visit state (tracking stops for the rest of the visit, F-09) | Step components are destroyed on tab switch, so component state equals visit state | guide §10.1 |
| Busy overlay during process/step entry | `<ims-busy>` + `isBusy` | guide §10.2 |
| Typed endpoints and URLs | `ApiService.httpCall`, `APP_STATIC_CONFIG`, domain API services | guide §14 |

---

## 4. UI/UX gaps

### 4.1 Page chrome

| ID | Requirement | Today | Gap | Tier | P | Size |
|---|---|---|---|---|---|---|
| UX-01 | **Bottom toolbar** with round icon buttons (9 actions) and a message area (spec §2.1, image 07). | ❌ | No toolbar component and no slot for it in `ims-shell` (the shell projects only `ims-top-bar` and `ims-insured-header`). | T1 (slot + generic toolbar/icon-button), T2 (the IMS actions) | P1 | M |
| UX-02 | **Message area** in the toolbar showing step messages, warnings and the lock message `התהליך נעול על ידי המשתמש: …` (spec §2.1, §14, TC-RO-02, TC-CMP-01). | ❌ | No messages viewer component. Depends on FN-20. | T1 | **P0** | M |
| UX-03 | **Top bar**: logo, process type, process number, user, company, environment, date/time, logout (spec §2.1). | ⚠️ placeholder | `TopBar` shows a fixed text. Needs content projection or inputs for brand, process title, user info and actions. | T1 (layout), T2 (IMS content) | P1 | S |
| UX-04 | **Insured header**: name, ID, gender, birth date, age, address with grey captions; process-source line; red alert line (spec §2.1). | ⚠️ placeholder | `InsuredHeader` shows a fixed text. A generic "caption/value strip" layout is infra; the fields are IMS. | T1 (strip layout), T2 (content) | P1 | S |
| UX-05 | **Shell layout**: process column and info column at 50% / 50% (spec §2). | ⚠️ | Shell targets 70/30 and the SCSS class (`.step-tabs`) does not match the template (`steps-tabs`), so no width applies. Make the split configurable. | T1 | P1 | S |

### 4.2 Step tabs

| ID | Requirement | Today | Gap | Tier | P | Size |
|---|---|---|---|---|---|---|
| UX-06 | Legacy tab look: 30 px high, 15 px bold, `#D0E2FF` active background, `#2C7CFF` label, 2 px blue top border on the container, 5 px padding (spec §3). | ⚠️ | `lib-tabs` is 38 px, 12 px, different colours and 1 rem panel padding. Its CSS variables cover colours but not size, font or padding. Add variables for metrics, then set the IMS theme (UX-31). | T1 | P1 | S |
| UX-07 | **Error indicator** (material `error` icon) on tabs listed in `invalidTabsList` (spec §3). | ❌ | `StepVm` has no error flag; the tab label template shows only the label. Needs FN-08. | T1 | P1 | S |
| UX-08 | Disabled tab "greyed out". | ✅ | `aria-disabled` style exists (opacity 0.5). Align the look in the theme. | T1 | P2 | S |

### 4.3 Form controls

| ID | Requirement | Today | Gap | Tier | P | Size |
|---|---|---|---|---|---|---|
| UX-09 | **Boolean radio** "כן / לא" with image radios (`radio_ok.png` / `radio_off.png`), required meaning "not null" (B6, VR-02, TC-FRM-07). | ❌ | No radio control. Also see FN-27 (required semantics). | T1 | **P0** | S |
| UX-10 | **Autocomplete** for a list of 174 items: label `code - value`, min 2 characters, case-insensitive substring match, "not found" text `לא נמצאו תוצאות`, error `autocompleteNotInList`, a ✕ clear icon, disabled state, tooltip of the selected text (B8, spec §6.3, VR-04, F-01 … F-07, TC-EVT-05 … 15). | ❌ | No autocomplete. `@angular/aria/combobox` + `listbox` exist as headless building blocks. The control must emit "selected item" and "typed text" separately because the step writes three process fields on selection and the legacy keeps the old event on partial text. | T1 | **P0** | L |
| UX-11 | **Date picker**: text input `DD/MM/YYYY` with placeholder `...`, calendar glyph, Hebrew month names, week starting Sunday, days after `maxDate` disabled, out-of-range typed dates become `null` (B7, spec image 14, VR-05a/b, TC-EVT-03). | ⚠️ | `ims-date-input` is a native `<input type="date">`: browser-locale format, no Hebrew calendar, no `maxDate` on the picker, no typing format. | T1 | **P0** | L |
| UX-12 | **Checkbox list** (multi-value) for "אמצעי התקשרות מועדף", sorted, per-item disabled, list-level required with tooltip (spec §8 item 7, VR-20, VR-22). | ❌ | `ims-checkbox` is single boolean only. | T1 | P1 | M |
| UX-13 | **Image-style checkbox** (`checkbox.png` with `checked`/`disabled` classes) for "דיוור סוכן", "משלוח דואר" (spec §15). | ⚠️ | `ims-checkbox` is a native checkbox. Needs a themeable look. | T1 | P2 | S |
| UX-14 | **Select width variants** (82 px, 96 %, 90 %) and `long-text` style (spec §6.2). | ⚠️ | Controls are always `width: 100%` of the host. Width can be set by the consumer on the host element; document it rather than add API. | T1 | P2 | S |
| UX-15 | **Identity input with search** (🔍, auto-match on blur, messages "איש קשר כבר קיים", "לא נמצאו פרטי איש הקשר במערכות החברה") (spec §8 item 2, VR-15 … 17). | ❌ | Domain control built on a text input + async validation. | T2 | P1 | M |
| UX-16 | **Phone input**: prefix select + number (spec §8 item 5). | ❌ | Composite control. | T2 | P1 | S |
| UX-17 | **Address panel** with city/street autocompletes, free-address checkbox, zip-code site button (spec §8 item 5). | ❌ | IMS-wide composite, built on UX-10. | T2 | P1 | L |

### 4.4 Field presentation and validation feedback

| ID | Requirement | Today | Gap | Tier | P | Size |
|---|---|---|---|---|---|---|
| UX-18 | **Invalid look**: red border `#FF7F7F`; the message(s) in the control's `title` tooltip, built from a custom map or the translated `general.form.invalid.<key>` (spec §10.3, VR-01, VR-03). | ❌ | Controls only set `aria-invalid`. No error display, no message translation map. Needs a field-error presenter (wrapper or directive) and default messages per error kind. | T1 | **P0** | M |
| UX-19 | **Read-only look**: `pointer-events: none; cursor: not-allowed; opacity: .8` on every interactive widget; tooltips still work (spec §10.1, TC-RO-01). | ⚠️ | Controls get `readonly`/`disabled` from the form, but there is no shared read-only style, and nothing applies the step's `isReadonly` to the form (FN-05). | T1 | **P0** | S |
| UX-20 | **Label / control rows**: `label | control` table rows, 35 px row height, label 14 px `#19194E` (spec §6.1). | ⚠️ | `ims-field-wrapper` puts the label above the control (grid) or beside it (`inline`, checkbox order). Needs a horizontal label mode with a configurable label width, usable inside a form-row layout (UX-22). | T1 | P1 | S |

### 4.5 Layout components

| ID | Requirement | Today | Gap | Tier | P | Size |
|---|---|---|---|---|---|---|
| UX-21 | **Panels**: summary panel `#EEEEEE`, details panel `#F0F0F0`, 14 px padding, bottom border, 3 px radius (spec §5, §6). | ❌ | No panel/section component. | T1 | P1 | S |
| UX-22 | **Form grid**: full-width row, then two columns 40 % / 60 %; a row with 4 cells (date label, date, event label, event + toggle) (spec §6.1). | ❌ | No row/column layout (listed as planned in `documentation/forms.md`). | T1 | P1 | M |
| UX-23 | **Label/value grid** for the summary: up to three label/value pairs per row with fixed column widths (12/20/12/20/13/20 %), ellipsis + tooltip on long values (spec §5.1). | ❌ | Read-only "description list" layout. | T1 | P1 | S |
| UX-24 | **Section header bar** with a collapse/expand toggle (`collapse_light.png` / `expand_light.png`), 32 px, `#C0D8FF`; collapsed content removed from the DOM (spec §7.1, TC-CPT-04). | ❌ | No expander. `@angular/aria/accordion` is available as a base. | T1 | P1 | S |
| UX-25 | **Data table**: striped rows, hover, fixed column widths, sticky header, `max-height` with scroll, icon columns (delete, edit, envelope), cells with ellipsis + tooltip (spec §7.2, TC-CPT-01). | ❌ | No table component (planned "Table for Form Arrays" / "Table with Expander rows"). | T1 | P1 | M |
| UX-26 | **Action link with icon** ("הוסף איש קשר" + `add_row.png`) inside a disable-able fieldset (spec §7.3, TC-CPT-06). | ❌ | Small, but recurring across screens. | T1 | P2 | S |
| UX-27 | **Buttons**: primary navy button 24 px with an optional trailing icon (`arrow_left_alt`), disabled state, button row aligned left (spec §5.2). | ❌ | No button component or button styles. | T1 | P1 | S |

### 4.6 Overlays and feedback

| ID | Requirement | Today | Gap | Tier | P | Size |
|---|---|---|---|---|---|---|
| UX-28 | **Modal dialogs**: info (`הודעת מערכת`, `סגור`), warning (`אזהרה`), error (`תקלה`), system error (`אירעה תקלה בהעברת הנתונים …`), confirm (two buttons), and **component dialogs** with data in/out (contact person, close claim, select super claim, risk model). Docking to the process column (`open-modal-right`, ≈600 px), title bar with ✕, footer band (spec §8, §9.4–9.6, §10.2, test plan §5.3 "Modal conventions"). | ❌ | No dialog service or dialog shell. Depends on FN-21. | T1 | **P0** | L |
| UX-29 | **Tooltips** with placement (`left`, `top`, `bottom`) on icons, values and controls; used throughout the header, the event field, the contacts table (spec §5.1, §6.2, §7.2, images 10, 11). | ❌ | No tooltip directive. The native `title` attribute does not support placement or the legacy look. | T1 | P1 | M |
| UX-30 | **Busy spinner with a message**: `אנא המתן בעת הבאת האירועים הרלוונטיים...` (SP-04), `אנא המתן...` covering the screen during completion (F-16). | ⚠️ | `<ims-busy>` supports a label, but the shell's instance is driven only by `isBusy` (process/step entry). No service to show a global spinner with a message from any flow. Depends on FN-22. | T1 | **P0** | S |

### 4.7 Theme, icons and formatting

| ID | Requirement | Today | Gap | Tier | P | Size |
|---|---|---|---|---|---|---|
| UX-31 | **Legacy design tokens**: navy `#00005F`, blue `#2C7CFF`, text `#19194E`, panel greys, invalid red, link blue, page background gradient, Arial 14 px / 20 px (spec §15). | ⚠️ | The token set (`--n/p/t/a/s-*`) is a new palette; the base font is Segoe UI. Add an IMS theme layer (semantic tokens such as `--ims-color-primary`) mapped to the legacy values, used by all infra components. | T1 (semantic tokens), T2 (IMS values) | P1 | M |
| UX-32 | **Icons**: Bootstrap glyphicons (calendar, plus, minus, pencil, search), Material Symbols Sharp (`arrow_left_alt`, `error`), PNG assets (info, add/delete row, envelope, radio, checkbox, collapse/expand) (spec §15). | ❌ | No icon component, no icon font, no shared asset folder. | T1 (icon component + registry), T2 (asset set) | P1 | S |
| UX-33 | **Date display** `DD/MM/YYYY` (`imsDatestamp`) for epoch-ms values, including `null` (spec §5.1). | ❌ | No pipes in infra. | T1 | **P0** | S |
| UX-34 | **Common display formats**: `value (code)`, `(code)value`, phone `'0' + number`, address joining with collapsing empty parts (spec §5.1, §7.2). | ❌ | Small formatting helpers. `code/value` formatting is generic; phone/address are IMS. | T1 (code/value), T2 (phone, address) | P1 | S |
| UX-35 | **Ellipsis text with tooltip** (`text span (ellipsis, tooltip = value)`) used in a dozen places. | ❌ | One directive/component instead of repeating CSS + tooltip. Depends on UX-29. | T1 | P1 | S |
| UX-36 | **Accessibility**: the project rules require AXE-clean, WCAG AA (`AGENTS.md`). The legacy image radios, glyph buttons and icon-only actions are not accessible as such. | ⚠️ | New controls (UX-09 … 13), icon buttons and dialogs must include roles, labels, focus management. Make it part of each component's definition of done. | T1 | P1 | — |

---

## 5. Functional and architectural gaps

### 5.1 Step lifecycle and navigation

| ID | Requirement | Today | Gap | Tier | P | Size |
|---|---|---|---|---|---|---|
| FN-01 | **Complete step** ("המשך"): run the step's completion logic, replace the process with the server's, decide the continuation (`Next` / `Stay` / …), enable and enter the next step (spec §9.4, TC-CMP-01). | ⚠️ | `onComplete`, `OnCompleteResult` and `ContinueAction` are declared, but `ProcessStore` never calls `onComplete` and has no `completeStep`. The "calculate next step" function in `todo.md` is not written. `OnCompleteResult` cannot carry a new process. | T1 | **P0** | M |
| FN-02 | **Exit step hook**, awaited before the next step is entered: legacy sends `createScreenControlPage` on leaving, by tab click or after a successful המשך (F-17, SP-11, TC-TAB-02, TC-ENT-03). | ❌ | No `onExit` on `ProcessStep`; `_onEnterStep` does not run anything for the step being left. The hook also needs the step's rendered DOM (FN-34). | T1 | **P0** | S |
| FN-03 | **Step-entry errors**: a failed lookup on entry shows no modal and leaves the selects empty (TC-ENT-06); other failures must be shown. | ⚠️ | Entry errors are caught and only logged (`console.error`). There is no per-hook error policy (silent / message / modal). | T1 | P1 | S |
| FN-04 | **`selectedTab` correctness**: the process sent to the server carries `selectedTab` (spec §11). | ⚠️ | Bug: the `selectStep` updater returns early when the clicked step equals `process.stepName`, so `selectedTab` is not updated in that case. | T1 | **P0** | S |
| FN-05 | **Read-only applied to the step content**: every input non-interactive in read-only states (spec §10.1, TC-RO-01 … 04). | ⚠️ | `StepVm.isReadonly` is computed but not passed to the step; each step must wire it into its form. Provide it once: a `stepContext()` (FN-07) and an `imsForm` option that adds `readonly(path, …)` automatically. | T1 | **P0** | S |
| FN-06 | **Runtime "all steps read-only"**: after `getDataFromPreviousProcess` returns `-95`, every step becomes read-only (SP-14, TC-CNT-04). | ❌ | Overrides exist only for enable/disable (`enableAllSteps` / `disableAllSteps`), and cannot be cleared. Add a read-only override and a reset. | T1 | P1 | S |
| FN-07 | **Step context for sub-components**: the המשך button lives in the header sub-component (Block A) but depends on the form validity of Block B and on CONT state (spec §4 `disableNext`). | ⚠️ | Step components get no inputs and there is no step-scoped context. Recommended: a step-scoped provider (or the step component passing its `FieldTree` down as an input) exposing the form, the step VM, `isReadonly` and `complete()`. Define one pattern in infra. | T1 | P1 | S |
| FN-08 | **Tab error state** from `invalidTabsList` in server responses (spec §3). | ❌ | No place in the store to hold it; responses are not interpreted by the infra. Needs a store field and `StepVm.hasError`. | T1 | P1 | S |
| FN-09 | **Browse mode**: in a completed process every tab is clickable (spec §3, TC-RO-03). | ⚠️ | `enableAllSteps()` exists but nothing calls it; it should be a declarative rule (e.g. process config `browseMode` predicate) rather than an imperative call. | T1 | P1 | S |
| FN-10 | **Leave the process / go home** after a successful close (spec §9.5 "navigate home"), and `ContinueAction` values `HOME`, `NEXT&HOME`, `PREVIOUS&HOME`. | ❌ | There is no "home" concept: the app opens one process per page load. Needs an adapter-level `exitProcess()` (close window, redirect to the work queue) that the store can call. | T1 (contract), T2 (IMS behaviour) | P1 | S |
| FN-11 | **Navigate to a sub-tab of another step** ("go to the letters sub-tab" when draft letters block closing, spec §9.5 step 3.2, SP-17). | ❌ | Steps have no sub-steps; nothing addresses a tab inside a step. | T1 | P2 | M |

### 5.2 Change tracking and field reactions

| ID | Requirement | Today | Gap | Tier | P | Size |
|---|---|---|---|---|---|---|
| FN-12 | **User-change detection**: values written during entry (lookups, defaults, SP-01) and server refreshes (TC-TRK-07) must **not** count as user changes; typed/picked values must (TC-TRK-01, 02). | ❌ | `imsForm` writes every change through the same `updateProcess`. Neither the store nor the form records *who* changed a value. Add an origin to updates (user via form vs. programmatic) and a per-field "user-dirty" signal. | T1 | **P0** | M |
| FN-13 | **One-shot change trigger on a field list**: on the first user change of any of N fields, run an action once, until the next visit (spec §9.3, SP-08, SP-09, TC-TRK-02 … 06). | ❌ | Can be hand-written with `toObservable` (guide §12.7) but cannot exclude programmatic changes without FN-12. A reusable `onFirstUserChange(fields, action)` belongs in infra forms. | T1 | **P0** | S |
| FN-14 | **Field writeback rules (sync)**: when X changes, update Y (e.g. picking an event writes `eventId`, `eventTypeId`, `eventDesciption`; "מבוטח" forces the number 0, SP-02). | ❌ | Planned in `documentation/forms.md` and sketched in `ims-form.ts` comments, not implemented. | T1 | P1 | M |
| FN-15 | **Async field reactions**: on event-date change, clean claim-line dates, show a spinner, call API-03 then API-04, replace the event list (spec §9.2, SP-03, SP-04, TC-EVT-01, 04). | ❌ | Same as FN-14 plus async sequencing, spinner (FN-22) and "apply the result to the latest process". A rule shape such as `onFieldChange(path, async (value, prev, ctx) => …)` with built-in queueing. | T1 | **P0** | M |

### 5.3 Forms

| ID | Requirement | Today | Gap | Tier | P | Size |
|---|---|---|---|---|---|---|
| FN-16 | **Draft (working-copy) forms** for modals: edit a copy of a contact person, then save via the server or cancel with no change to the process (TC-CPM-02, TC-CPM-13); the close-claim modal must also be able to cancel (D-05). | ❌ | `imsForm` binds only to the live process. Need `draftForm(initial, schema)` returning a form over a local signal, plus `commit()` / `reset()`. | T1 | **P0** | S |
| FN-17 | **"Value must be chosen" for booleans**: `sendSMSFlag` required means not `null`; `false` is valid (VR-02). | ⚠️ | Signal Forms `required` rejects `false`. Provide `requiredNotNull(path)` in infra validators and document when `required` (must be `true`, VR-19) is right. | T1 | **P0** | S |
| FN-18 | **Date rules on epoch-ms numbers**: max = end of today, ±100 years, day-level comparisons (VR-05a/b, spec §9.2 "earlier than"). | ❌ | Angular `maxDate`/`minDate` require `Date`. Add `maxDateMs`, `minDateMs`, `dateInRange` validators and the day utilities in FN-33. | T1 | **P0** | S |
| FN-19 | **Default error messages per kind** (`required` → `שדה חובה`, `autocompleteNotInList`, parse errors `DD/MM/YYYY תאריך לא תקין`) and per-field overrides (spec §10.3). | ❌ | Each rule needs a hand-written message today. Add a message registry used by the error presenter (UX-18). | T1 | P1 | S |
| FN-40 | Options: sorting (by value, by code) and de-duplication before `withOptions` (B3, B5; duplicate keys throw). | ⚠️ | Works with inline code; a small `sortBy`/`uniqueBy` helper in `common/utils` avoids repeating it. | T1 | P2 | S |

### 5.4 Messages, dialogs and busy state (services)

| ID | Requirement | Today | Gap | Tier | P | Size |
|---|---|---|---|---|---|---|
| FN-20 | **Messages service**: add one/many, remove by id / refId, clear, keep "the first message of each `processMessageType`" (F-15, SP-10), prefix `פוליסה {refId}: ` and de-duplicate (F-19, SP-22), levels info/warning/error, lookup-driven texts. Used by completion (message 129), CONT (message 81, F-29), the documents step (`שים לב, יש ללחוץ "המשך"…`), the lock message. | ❌ | Nothing exists. The infra part is the store + viewer; the IMS part is the mapping from `ImsApiModels.Message` (level, refId, messageId) and the special filters. | T1 (store, viewer), T2 (IMS mapping and rules) | **P0** | M |
| FN-21 | **Dialog service**: `info`, `warning`, `error`, `confirm`, `systemError`, and `open(Component, data)` returning a promise of the result; positioning in the process column; focus trap; ESC/✕ handling (spec §8, §9.4–9.6, VR-08, VR-26, test plan §5.3). | ❌ | Nothing exists. `@angular/cdk` 22.1.7 is installed transitively through `@angular/aria` but is not a declared dependency (decision DC-01). | T1 | **P0** | M |
| FN-22 | **Busy service**: `busy.run(label, promise)` / `busy.show(label)` with nesting, shown by the shell's overlay together with `isBusy` (F-16, SP-04). | ❌ | Only the store's entry state drives the shell overlay. | T1 | **P0** | S |
| FN-23 | **Message templates**: lookup messages with `%s` placeholders (`מספר קבלה %s דווח גם בתביעה מספר :%s`, `צו שיפוטי למבוטח - %s`) (spec §5.3, F-32). | ❌ | A `formatMessage(template, ...args)` utility in `common/utils`. | T1 | P1 | S |

### 5.5 Lookups

| ID | Requirement | Today | Gap | Tier | P | Size |
|---|---|---|---|---|---|---|
| FN-24 | **Per-entry lookups**: API-01 `getHeaderCodeValue` and API-02 `getHealthClaimDetailsCodeValue` are sent on **every** step entry (test plan §5.2, TC-ENT-03). | ⚠️ | Lookups are loaded once per page and never refreshed. The current config lists `claimDetailsCodeValue` in `requiredLookups`, so re-entry will not repeat API-02: the call set differs from the legacy one. Add a lookup **scope**: `'page'` (today), `'entry'` (reload on each entry of a step that requires it), `'process'`. | T1 | **P0** | M |
| FN-25 | **Session-wide cache across processes**: API-05/06/07 and API-19 are cached for the whole browser session, across processes and insureds (F-28, D-07, TC-ENT-03). | ⚠️ | The infra cache lives for one page; one page = one process. Reproducing cross-process caching needs a persistent scope (`sessionStorage`). Decide first whether the new app keeps one page per process (DC-03). | T1 | P2 | S |
| FN-26 | **Shared lookup definitions across configs**: the health header lookups (form, rate, insured_type, message) and core translations (`REFERANT` → `מיישב`) are used by many processes (spec §5.1, §13). | ⚠️ | Lookups are declared per config. Spreading a shared lookup object into several configs works but is not a documented pattern; app-wide lookups (translations) have no home. Add "lookup fragments" and an app-level lookup registry. | T1 (mechanism), T2/T3 (definitions) | P1 | S |
| FN-27 | **Query data that depends on process values**: the relevant-events list depends on `medicalEventDate` and is reloaded when it changes (API-03). | ⚠️ | Not a lookup (lookups ignore later process changes). Use `resource({ params: () => date, loader })` in the step or a data service; document it as the standard "process-dependent query" pattern, with an option to suppress the call when the param is `null` (TC-ENT-02). | T1 (pattern/doc) | P1 | S |

### 5.6 Server communication (IMS shared layer)

| ID | Requirement | Today | Gap | Tier | P | Size |
|---|---|---|---|---|---|---|
| FN-28 | **Global HTTP policy** (test plan §5.3): `resultCode -99` → system-error modal and the call **throws** (F-18); `-90` passed to the caller; HTTP 0 → `שגיאה בפניה לשרת`; 4xx/5xx → `HttpClient server failure, code: …`. | ⚠️ | `ApiService.httpCall` shows a browser `alert` for -99/-90/60 and returns the response. Rewrite on top of FN-21, with typed errors the callers can catch. | T2 | **P0** | S |
| FN-29 | **Logger service** (`loggerController` single/bulk). Its calls are an allowed difference in the test plan, but the legacy app uses it for errors. | ❌ | URLs exist in the static config; no service. | T2 | P2 | S |
| FN-30 | **Spinner integration** for long calls (F-16). | ❌ | Depends on FN-22; `httpCall` could accept a `busyLabel`. | T2 | P1 | S |
| FN-31 | **Endpoints of this step** in the API services: `getMedicalEventList`, `endClaimDetailsStep`, `getHeaderCodeValue` (health), `getHealthPriorSuperClaims`, `getSuperClaimList`, `getDataFromPreviousProcess`, `getClaimStatusCloseCancelReasonsList`, `cancelAndCloseProcess`, `getScoreExplainability`, contact-person endpoints, `getAgentsByInsured`, `findInsuredByCriteria`, … (API-01 … 22). | ⚠️ | URLs exist in `app-static-config.ts`; only some methods exist in `AmbulatoryApiService` / `HealthApiService`. Not an infra gap, but contact-person and agent endpoints are IMS-wide and belong in a shared API service (T2). | T2, T3 | **P0** | M |

### 5.7 IMS-wide and domain capabilities

| ID | Requirement | Today | Gap | Tier | P | Size |
|---|---|---|---|---|---|---|
| FN-32 | **Contact persons** block (table, collapse, add/edit/delete, refresh) and the **contact person modal** with its rules (VR-14 … 24, SP-18 … 21, TC-CPT-*, TC-CPM-*). Used by all claim processes; HMO and ambulatory variants differ by small flags (edit disabled for HMO, delete hidden for the insured in ambulatory, type filtering). | ❌ | The largest single reusable piece. Build as an IMS shared feature with a configuration object (allowed types, delivery column, default-type map, ambulatory special cases), using UX-25, UX-28, FN-16, UX-12, UX-15 … 17. | T2 | **P0** | L |
| FN-33 | **Date and time utilities** with an explicit time-zone policy: end of today, start of day, day comparison, "30 days since" (SP-16), conversion between UTC-midnight timestamps from the native date input and the values the legacy app sends. | ❌ | Nothing in `common/utils`; `ims-date-input` stores UTC midnight. Bodies must match the legacy types and values exactly (test plan §1.3). | T1 | **P0** | S |
| FN-34 | **Screen capture service**: send an HTML snapshot of the step (`screenName`, `docType: 'HTML'`, `policyId: 111`, …) when leaving it (API-09, TC-TAB-02). | ❌ | Needs FN-02 and access to the step's DOM. The capture is IMS-specific; the "give the exit hook the step element" part is infra. | T1 (hook + element), T2 (service) | **P0** | S |
| FN-35 | **Health summary header** (Block A): shared by health processes (`ims-health-main-header`), including insured type, form/rate names, alert line, tooltips, the three buttons, risk-model auto-open (spec §5, §9.1, §9.6). | ❌ | Domain component. Built from UX-23, UX-27, UX-29, FN-23. | T3 | **P0** | M |
| FN-36 | **Close-claim modal** and flow (reasons, default reason 7, date, letter checks, close, success → home; `-90` → red textarea) (spec §9.5, TC-CLS-*). | ❌ | Health-claim domain feature built on FN-21, FN-16, FN-10. | T3 | P1 | M |
| FN-37 | **Risk-model dialog** (sections, disabled feedback buttons in this step, process returned on close, validation-error alert) (spec §9.6, F-23, F-24, TC-RSK-*). | ❌ | Health-claim domain dialog on FN-21. | T3 | P1 | M |
| FN-38 | **Select super claim** (CONT) dialog with a radio table (spec §10.2, VR-25, TC-CNT-03 … 05). | ❌ | Domain dialog on FN-21 + UX-25 (with row selection). | T3 | P1 | S |
| FN-39 | **Process-scoped data store**: policies metadata (`queryPoliciesMetaData`), prior super claims "cached for the process" (TC-CNT-09), event lists that other steps read. | ⚠️ | Ad-hoc root services with signals (`AmbulatoryDataService`). Fine for one process per page, but there is no common shape, no reset on process change, no devtools visibility. Provide a small `processDataStore()` helper (signal store with devtools, reset on `resetProcess`). | T1 | P1 | S |

---

## 6. Model and contract gaps

| ID | Requirement | Today | Gap | Tier | P | Size |
|---|---|---|---|---|---|---|
| MD-01 | **Nullability per spec §11**: `medicalEventDate`, `submitedBy`, `sendSMSFlag`, `superClaimNum`, `claimNum`, `eventId`, `eventTypeId`, `numOfChild`, `externalInsurerId`, `reasonForOpenClaim`, `legalAttention`, `supervisionComplaint`, `remark`, … can be `null`. | ⚠️ | Typed as non-nullable in `SuperClaim`, `HealthOperativeClaim`, `ContactPerson`. The form controls write `null`, so the types are wrong at runtime. | T2 (ims-models) | **P0** | S |
| MD-02 | **Missing fields** used by the step: claim-line `serviceDate`, `invoiceDate` (SP-03); `transmission.mode`, `openingSource`, `messages` on the process; `broadcastList[].riskModelResult.riskRunId`; `documentsPackage.sentDocuments` details; contact-person address shape. | ⚠️ | Some exist, some do not; audit against spec §11 and the live sample. | T2 | **P0** | S |
| MD-03 | **`TaskName`**: the step checks `APPROVAL`, `REFERANT`, `CLAIM_DETAILS`, `DOCTOR_DECISION`, `COMPLETED`, `CANCELED` (spec §10.1). | ⚠️ | `Model.TaskName` in `common` has only 5 values (no `CLAIM_DETAILS`, `DOCTOR_DECISION`); `ImsModels.TaskName` is complete but `BaseProcess.taskName` uses the common one. Make `BaseProcess` generic over the task-name type, or widen it. | T1 | P1 | S |
| MD-04 | **Code/value types**: lookups arrive as `CodeValueDynamic`, `StringCodeValueType` (string codes such as `"AAA0007"`), `CodeValue` with nullable fields; the option mappings expect `{code: number, value: string}`. | ⚠️ | No mapping for string-coded items (events) and none for nullable `CodeValue`. Add `stringCodeValueOptions` and decide one canonical model type. | T1 (mappings), T2 (model cleanup) | P1 | S |
| MD-05 | **Value-type fidelity in requests**: `1` ≠ `"1"`, `null` ≠ missing (test plan §1.3); D-01/D-02 decide whether selects store strings like the legacy app. | ⚠️ | Infra selects store the mapped value type (numbers). Replicating the legacy strings needs a mapping per field. Not a gap if the team chooses "Fix". | T4 / decision | P1 | — |
| MD-06 | **Completion result contract**: `IHealthClaimProcessOutput { failed, resultCode, messages, baseProcess }` and continuation `Next | Stay` (spec §9.4). | ⚠️ | Covered by `ImsApiModels.HealthClaimProcessOutput`; the infra `OnCompleteResult` cannot return a process (FN-01). | T1 | **P0** | S |

---

## 7. Quality and verification gaps

The test plan is the acceptance oracle: same UI, same requests, same bodies. The infrastructure has nothing yet to run it.

| ID | Need | Today | Gap | Tier | P | Size |
|---|---|---|---|---|---|---|
| QA-01 | **Fixture-driven adapter**: open the real app on a recorded process (FX-01 … FX-19) without the real login. | ❌ | `ims-app`'s adapter only logs in through `tkn` / `sessionManagerId`. `process-app` shows the fake-adapter pattern; add a dev/test adapter for `ims-app` selected by configuration. | T1 (adapter switch), T2 (fixtures) | P1 | S |
| QA-02 | **HTTP record/replay and request comparison** (deep-equal bodies, ignore `pageHtmlContent` and logger calls), and response stubs for `failed`, `-99`, `-95`, HTTP 500 ("stub" tests). | ❌ | No interceptor or test harness. An `HttpInterceptor`-based recorder/stubber in `ims-app` plus Playwright `page.route` for E2E. | T2 | P1 | M |
| QA-03 | **E2E runner** for the test cases (TC-*, E2E-*). | ❌ | Vitest is configured for unit tests; no Playwright. | T2 | P1 | M |
| QA-04 | **Unit tests for the infra rules** (enable/read-only/visible precedence, selected step, lookups timing, `selectStep` bug FN-04). | ⚠️ | Only `promises.spec.ts` exists. The TODO in `steps.helpers.ts` already asks for pure, testable rule functions. | T1 | P1 | M |
| QA-05 | **AXE checks** in CI for the new components (AGENTS.md). | ❌ | No accessibility test setup. | T1 | P2 | S |
| QA-06 | **Devtools visibility of user vs. programmatic updates** to debug change tracking. | ⚠️ | All form writes appear as `[Process] Update Process`. FN-12 should give them distinct action names. | T1 | P2 | S |

---

## 8. Step-local work (not infrastructure)

These items are specific to the claim-details screen. They should **not** be generalised; they are listed so the boundary is explicit.

| Item | Spec / test reference | Built from |
|---|---|---|
| The claim-details form layout (B1 … B11), labels, widths, row structure | spec §6.1, §6.2 | UX-20, UX-22, controls |
| Event list logic: relevant vs. all events, `+`/`−` toggle, `policy_event` vs. entry list fallback (D-08), empty-list behaviour (F-07) | spec §6.3, SP-05, TC-EVT-05, 06, 14 | UX-10, FN-27 |
| Event selection writes `eventId`, `eventTypeId`, `eventDesciption`; legacy "clear" and "partial text" semantics (F-01 … F-06, D-04) | spec §6.3, TC-EVT-07 … 12 | UX-10, FN-14 |
| Child-count row condition (`all_policy_events_child`, `type === 1`) | spec §6.2 B11, SP-06 | schema `hidden` |
| Final-decision lock (`claimLineTypeID !== 4 && claimApprovalType.code === 2`), recomputed after CONT selection | spec §6.4, SP-07 | `computed` + schema rules |
| Default applicant (`openingSource !== 'BROADCAST'` → 1) as a non-user change | SP-01, TC-ENT-04 | FN-12 |
| Change-tracking field list and its legacy quirks (`hmoId`/`selectedEvent` mismatch D-03, `numOfChild` timing D-09, stop after המשך D-13) and the effect (`claimDetailsUpdated`, `ruleEngineFlag`, `setCurrentStep`) | spec §9.3, SP-08, SP-09 | FN-13 |
| Claim-line date cleanup on date change | SP-03 | `mutate`, FN-15 |
| Applicant ↔ contact-type rule before completion, message 129 | spec §9.4, VR-08, TC-CMP-02, 03 | FN-20, FN-21 |
| `disableNext` composition (form invalid, CONT without claim number, message 93 dead rule D-10) | spec §4, §9.4 | FN-07 |
| Completion sequence of this step (clear messages keeping the first per type, call `endClaimDetailsStep`, show only failed-response messages F-14) | spec §9.4, SP-10 | FN-01, FN-20, FN-22 |
| CONT loading of prior claims and message 81 (inverted removal D-06) | spec §10.2, SP-12 | FN-20, FN-38 |

---

## 9. Reuse map: where each piece should live

Which future screens need each reusable piece is a strong indicator that it belongs in shared code. "Other steps" refers to the six other ambulatory steps and the nursing/life steps already configured.

### 9.1 T1: shared infrastructure (`projects/infra`, `projects/common`)

| Piece | Gap IDs | Also needed by |
|---|---|---|
| **Step lifecycle**: `completeStep`, next-step calculation, `onExit` with step element, error policy for hooks, read-only override + reset, browse-mode rule, tab error state, step context | FN-01 … 09, MD-06 | Every step of every process (every step has "המשך"). |
| **Process exit** contract (`exitProcess`) | FN-10 | Close / cancel in every process, `HOME` continuations. |
| **Messages store + viewer** | FN-20, UX-02 | Every step (server messages, validation messages). |
| **Dialog service + dialog shell** | FN-21, UX-28 | Every process (warnings, confirmations, entity editors). |
| **Busy service** | FN-22, UX-30 | Every long call. |
| **Form extensions**: user-change origin, `onFirstUserChange`, field writeback (sync/async), draft forms, `requiredNotNull`, epoch-ms date validators, default error messages, error presenter, read-only option on `imsForm` | FN-12 … 19, UX-18, UX-19 | Every editable step (nursing claim details has the same tracking pattern). |
| **Controls**: boolean radio, autocomplete, date picker, checkbox list, themeable checkbox | UX-09 … 14 | Documents, insured requests, decision, payments, nursing steps. |
| **Layouts**: panel, form grid, horizontal field wrapper, label/value grid, expander header, data table, button, action link, ellipsis text, tooltip, icon | UX-20 … 27, UX-29, UX-32, UX-35 | Every screen. |
| **Shell**: toolbar slot, configurable column split, top bar / insured header layouts, tab metrics variables, semantic theme tokens | UX-01, UX-03 … 06, UX-31 | Every page. |
| **Lookups**: scopes (`page` / `entry` / `process` / `session`), fragments, app-level lookups, documented process-dependent query pattern | FN-24 … 27 | Every process. |
| **Process data store** helper | FN-39 | Any non-process shared state. |
| **Utilities** (`common/utils`): date/time with time-zone policy, `formatMessage`, `sortBy`/`uniqueBy`, `code/value` formatting, date pipe | FN-23, FN-33, FN-40, UX-33, UX-34 | Everywhere. |
| **Model typing**: generic `TaskName`, string-code option mapping | MD-03, MD-04 | Everywhere. |
| **Testing support**: adapter switch, rule unit tests, AXE | QA-01, QA-04, QA-05 | All development. |

### 9.2 T2: IMS shared layer

| Piece | Gap IDs | Also needed by |
|---|---|---|
| HTTP policy on `ApiService` (`-99`, `-90`, HTTP errors, typed errors, busy label), logger | FN-28 … 30 | Every server call in the app. |
| IMS message mapping (`ImsApiModels.Message` → messages store; refId prefix; per-type retention) | FN-20 (T2 part) | Every step. |
| Contact persons feature (block + modal + identity input + phone + address) | FN-32, UX-15 … 17 | All claim processes (nursing, surgery, HMO, …). |
| Screen capture service | FN-34 | Every step (every step sends a capture on leave). |
| Top bar / insured header / toolbar **content** and IMS theme values | UX-01, UX-03, UX-04, UX-31 | Every page. |
| IMS formatting (phone, address) | UX-34 | Contacts, insured header, letters. |
| Shared API services for IMS-wide endpoints (contact persons, agents, insured search, code values) | FN-31 | Many processes. |
| Model cleanup (nullability, missing fields, code/value types) | MD-01, MD-02, MD-04 | All processes. |
| Test harness: fixtures, HTTP record/replay, E2E | QA-01 … 03 | All screens rebuilt from the legacy app. |

### 9.3 T3: health-claim domain

| Piece | Gap IDs | Also needed by |
|---|---|---|
| Health summary header (incl. alert line, risk auto-open) | FN-35 | Every ambulatory step; surgery and HMO processes. |
| Close-claim modal and flow | FN-36 | Every health-claim step that shows the header. |
| Risk-model dialog | FN-37 | Claim details (read-only feedback) and the decision step (feedback enabled). |
| Select super claim dialog | FN-38 | CONT variants of health processes. |
| Health API endpoints | FN-31 | Health processes. |

---

## 10. Proposed designs for the key infrastructure additions

These are **proposals** to make the gaps concrete. None of this code exists. Names follow the existing infra style.

### 10.1 Step completion and exit (FN-01, FN-02, MD-06)

```ts
// config.model.ts: widen the result so a completion can return the new process
export type OnCompleteResult<P extends Model.BaseProcess = Model.BaseProcess> = {
  readonly continue: ContinueAction;
  readonly process?: P;              // replaces the store process when present
  readonly nextStepName?: string;    // explicit target, otherwise "next enabled step"
  readonly completionMessage?: string;
};

export type OnExitHook<P extends Model.BaseProcess = Model.BaseProcess> =
  (process: P, context: { readonly stepElement: HTMLElement | null; readonly reason: 'navigate' | 'complete' }) => MaybePromise<void>;

// ProcessStep gains:  readonly onExit?: OnExitHook<P>;
```

```ts
// ProcessStore
completeStep: async () => { /* run onComplete → apply process → resolveContinuation() → selectStep(next) */ },

// pure, unit-testable
export function resolveContinuation(steps: StepVm[], current: string, result: OnCompleteResult):
  { kind: 'step'; stepName: string } | { kind: 'stay' } | { kind: 'home' } { /* … */ }
```

`_onEnterStep` would run `onExit` of `originalStep` (awaited, errors handled by policy) before entering the next step. The shell registers the rendered step element so the hook can read it (screen capture).

### 10.2 Messages, dialogs, busy (FN-20, FN-21, FN-22)

```ts
@Service() export class MessagesService {
  readonly messages: Signal<readonly UiMessage[]>;           // { id?, refId?, level, text, kind? }
  add(m: UiMessage | readonly UiMessage[]): void;
  remove(predicate: (m: UiMessage) => boolean): void;
  clear(options?: { keep?: (m: UiMessage) => boolean }): void;
}

@Service() export class DialogService {
  info(text: string, options?: { title?: string; button?: string }): Promise<void>;
  warning(text: string): Promise<void>;
  error(text: string): Promise<void>;
  confirm(text: string, options?: { ok?: string; cancel?: string }): Promise<boolean>;
  open<C, D, R>(component: Type<C>, data: D, options?: { position?: 'process-column' | 'center'; width?: string }): Promise<R | undefined>;
}

@Service() export class BusyService {
  readonly label: Signal<string | null>;
  run<T>(label: string, work: () => Promise<T>): Promise<T>;   // nesting-safe
}
```

The shell shows `<ims-busy>` when `processStore.isBusy() || busy.label()`, and hosts the messages viewer in the toolbar slot.

### 10.3 Form extensions (FN-12 … 17)

```ts
// User vs programmatic origin: imsForm writes are "user"; updateProcess(p, { origin: 'program' }) is the default elsewhere.
readonly processForm = imsForm<P>(schema, { readonlyWhen: () => stepContext.isReadonly() });

// One-shot tracking on a field list, ignoring programmatic writes, re-armed per visit (component lifetime):
onFirstUserChange(this.processForm, [f.superClaim.submitedBy, f.superClaim.sendSMSFlag, /* … */], () => { /* … */ });

// Async reaction with built-in queueing and busy label:
onFieldChange(this.processForm.superClaim.medicalEventDate, async (date, previous) => { /* … */ },
              { busyLabel: 'אנא המתן בעת הבאת האירועים הרלוונטיים...', origin: 'user' });

// Working copy for modals:
const draft = draftForm(contactPerson, contactPersonSchema);   // draft.form, draft.value(), draft.reset()

// Validators:
requiredNotNull(path.superClaim.sendSMSFlag, { message: 'שדה חובה' });
maxDateMs(path.superClaim.medicalEventDate, () => endOfToday());
```

### 10.4 Lookup scopes (FN-24 … 26)

```ts
lookups: {
  claimDetailsCodeValue: { default: …, getter: …, scope: 'entry' },  // reloaded on each entry of a step requiring it
  contactPersonTypes:    { default: …, getter: …, scope: 'session' },
  ...healthHeaderLookups,                                           // shared fragment (T3)
}
```

`'page'` stays the default to keep the current behaviour.

---

## 11. Recommended delivery order

Ordered by dependency and by how early each piece unblocks the step. Each phase is usable on its own.

| Phase | Content | Gap IDs | Unblocks |
|---|---|---|---|
| **0. Foundations** | Model nullability and missing fields; `TaskName`; `selectStep` fix; date/time utilities and time-zone policy; `formatMessage`; date pipe; semantic theme tokens; icon component. | MD-01 … 04, FN-04, FN-33, FN-23, UX-33, UX-31, UX-32 | Correct types and values everywhere. |
| **1. Feedback services** | Busy service, messages store + viewer + toolbar slot, dialog service + dialog shell, HTTP policy on top of them. | FN-22, FN-20, UX-02, UX-01 (slot), FN-21, UX-28, FN-28, FN-30 | Every flow that shows a message or waits. |
| **2. Lifecycle** | `completeStep` + continuation, `onExit` + step element, hook error policy, read-only override, step context, `exitProcess`, screen capture service. | FN-01 … 03, FN-05 … 07, FN-10, FN-34, MD-06 | "המשך", leaving a step, read-only. |
| **3. Forms** | Change origin, `onFirstUserChange`, `onFieldChange`, draft forms, `requiredNotNull`, date validators, error messages and presenter, read-only look. | FN-12 … 19, UX-18, UX-19 | Change tracking, event-date cascade, modals. |
| **4. Controls and layouts** | Boolean radio, date picker, autocomplete, checkbox list; field wrapper horizontal mode, form grid, panel, label/value grid, expander, table, button, tooltip, ellipsis text; tab metrics. | UX-06, UX-09 … 14, UX-20 … 27, UX-29, UX-35 | The look of the screen. |
| **5. Lookups** | Scopes (`entry` first), fragments, app-level lookups, process-dependent query pattern, process data store. | FN-24, FN-26, FN-27, FN-39 | Identical call sets. |
| **6. IMS / domain features** | Health header, contact persons (block + modal + composite inputs), close-claim, risk model, select super claim. | FN-35, FN-32, UX-15 … 17, FN-36 … 38 | Blocks A and C, modals. |
| **7. Verification** | Fixture adapter, HTTP record/replay, E2E, rule unit tests, AXE. | QA-01 … 05 | Sign-off against the test plan. |

The step itself (§8) can start after phases 0–3 with the simplest controls, and be completed as phases 4–6 land.

---

## 12. Decisions needed

| ID | Decision | Options | Affects |
|---|---|---|---|
| DC-01 | Dialog technology | Add `@angular/cdk` as a declared dependency and build on `cdk/dialog` and `cdk/overlay` (also useful for tooltips and the autocomplete panel), **or** an in-house overlay. | FN-21, UX-28, UX-29, UX-10 |
| DC-02 | Legacy look vs. new design system | Reproduce the legacy look exactly (spec §15) through an IMS theme, **or** accept the new tokens where users would not notice. The test plan asks for "close enough that a user feels it is the same screen". | UX-06, UX-21 … 27, UX-31 |
| DC-03 | One page per process | Keep (then session-wide caching across processes, F-28, is not reproduced) **or** support switching processes in one page (store reset, lookup scopes, router). | FN-10, FN-25 |
| DC-04 | Time-zone policy for dates | Store UTC midnight (native input today) **or** local midnight; must match the legacy request bodies. Baseline first. | FN-33, UX-11 |
| DC-05 | Legacy defects D-01 … D-16 | Replicate or fix each (test plan §3). Several change request bodies (D-01, D-02, D-03, D-04, D-05, D-07, D-09, D-13). | FN-12, FN-13, MD-05, step logic |
| DC-06 | Location of the IMS shared layer | Folder inside `ims-app` (today) **or** a separate library like `infra`. A library makes the T1/T2 boundary enforceable. | All T2 items |
| DC-07 | Where "change origin" lives | In the store (`updateProcess(p, {origin})`) **or** only in `imsForm`. The store variant also serves devtools (QA-06). | FN-12 |

---

## 13. Traceability

### 13.1 Spec sections → gaps

| Spec section | Gaps |
|---|---|
| §2 Page context and layout | UX-01, UX-03, UX-04, UX-05 |
| §3 Step tabs bar | UX-06, UX-07, UX-08, FN-02, FN-04, FN-08, FN-09 |
| §4 Step content overview | FN-07 |
| §5 Claim summary header | FN-35, UX-21, UX-23, UX-27, UX-29, UX-33, UX-34, FN-23, FN-26 |
| §6 Claim details form | UX-09 … 11, UX-13, UX-14, UX-20, UX-22, FN-14, FN-15, FN-17, FN-18, FN-27, MD-04 |
| §7 Contact persons | FN-32, UX-24, UX-25, UX-26 |
| §8 Contact person modal | FN-32, FN-16, UX-12, UX-15 … 17, UX-28 |
| §9.1 Initialisation | FN-24, FN-26, FN-35 |
| §9.2 Event date change | FN-15, FN-22, FN-33 |
| §9.3 Change tracking | FN-12, FN-13 |
| §9.4 Completion | FN-01, FN-20, FN-21, FN-22, FN-28, MD-06 |
| §9.5 Close process | FN-36, FN-10, FN-11 |
| §9.6 Risk model | FN-37 |
| §10.1 Read-only | FN-05, FN-06, UX-19 |
| §10.2 CONT | FN-38, FN-20, FN-39 |
| §10.3 Validation visuals | UX-18, FN-19 |
| §11 Data model | MD-01 … 05 |
| §12 API contract | FN-28, FN-31 |
| §14 Messages | FN-20, FN-23, UX-02 |
| §15 Visual tokens | UX-31, UX-32 |

### 13.2 Test plan items → gaps

| Test plan item | Gaps |
|---|---|
| §1.3 Comparison rules (identical calls and bodies) | FN-24, FN-25, MD-01, MD-05, FN-33, QA-02 |
| §5.3 Global HTTP behaviour, modal conventions | FN-28, FN-21 |
| VR-01, VR-03 | UX-18, FN-19 |
| VR-02 | UX-09, FN-17 |
| VR-04 | UX-10 |
| VR-05a/b | UX-11, FN-18, FN-33 |
| VR-08, VR-09 | FN-20, FN-21 |
| VR-14 … 24 | FN-32, FN-16, UX-12, UX-15 |
| VR-26 | FN-21 |
| SP-01, TC-ENT-04, TC-TRK-01, TC-TRK-07 | FN-12 |
| SP-04, F-16 | FN-15, FN-22 |
| SP-08, SP-09, TC-TRK-* | FN-12, FN-13 |
| SP-10, F-15, F-19, SP-22, F-29 | FN-20 |
| SP-11, F-17, TC-TAB-02, TC-ENT-03 | FN-02, FN-34 |
| SP-14, TC-CNT-04 | FN-06 |
| SP-16, SP-17 | FN-36, FN-11, FN-33 |
| TC-ENT-03 (re-entry calls) | FN-24, FN-25 |
| TC-ENT-06 (lookup failure) | FN-03 |
| TC-CMP-* | FN-01, FN-20, FN-21, FN-22, FN-28 |
| TC-CPT-*, TC-CPM-* | FN-32, FN-16, UX-24, UX-25 |
| TC-CLS-* | FN-36 |
| TC-RSK-* | FN-37 |
| TC-CNT-* | FN-38, FN-39, FN-20 |
| TC-RO-* | FN-05, FN-06, FN-09, UX-19, UX-02 |
| TC-TAB-* | FN-02, FN-04, UX-06 |
| Fixtures FX-01 … FX-19, "(stub)" tests | QA-01, QA-02 |

### 13.3 Guide gap list → this document

The short gap list in [infrastructure-guide.md §17](infrastructure-guide.md#17-what-the-infrastructure-does-not-contain-yet) maps as follows: G-01 → FN-01; G-02 → FN-02, FN-34; G-03 → FN-20, UX-02; G-04 → FN-21, UX-28; G-05 → UX-01, UX-03, UX-04; G-06 → UX-09 … 12; G-07 → UX-21 … 26; G-08 → UX-18; G-09 → FN-14, FN-15; G-10 → FN-05; G-11 → FN-24; G-12 → FN-03, FN-28; G-13 → FN-06; G-14 → (not needed by this step); G-15 → UX-07, FN-08; G-16 → FN-22.
