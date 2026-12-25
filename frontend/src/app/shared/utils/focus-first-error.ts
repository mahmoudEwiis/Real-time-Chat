import { FieldTree } from '@angular/forms/signals';

/** Brings the user to the first problem of a form that could not be submitted. */
export function focusFirstError(form: FieldTree<unknown>): void {
  form().errorSummary()[0]?.fieldTree().focusBoundControl();
}
