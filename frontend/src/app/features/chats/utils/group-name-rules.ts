import { SchemaFn, maxLength, required, validate } from '@angular/forms/signals';

/** The rules match GroupRules in the API, which has the final say. */
export const groupNameRules: SchemaFn<{ name: string }> = (path) => {
  required(path.name);
  validate(path.name, ({ value }) =>
    value() !== '' && value().trim() === '' ? { kind: 'required' } : undefined,
  );
  maxLength(path.name, 100);
};
