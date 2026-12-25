/** One message per input. The key is the field name, "form" is for the whole form. */
export type FieldErrors = Record<string, string>

export const hasErrors = (errors: FieldErrors) => Object.keys(errors).length > 0

/** Thrown when input is not valid. The form shows each message next to its field. */
export class FieldValidationError extends Error {
  readonly fields: FieldErrors
  constructor(fields: FieldErrors) {
    super(Object.values(fields).join(' '))
    this.fields = fields
  }
}

export function throwIfInvalid(errors: FieldErrors) {
  if (hasErrors(errors)) throw new FieldValidationError(errors)
}
