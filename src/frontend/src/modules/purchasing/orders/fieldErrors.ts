/** Error text for each wrong field, for example { "lines.0.quantity": "Enter a whole number." }. */
export type DraftErrors = Record<string, string>

export const errorId = (field: string) => `error-${field}`

/** Connects an input to its error text, so a screen reader reads both together. */
export const invalidProps = (errors: DraftErrors, field: string) => ({
  'aria-invalid': !!errors[field],
  'aria-describedby': errors[field] ? errorId(field) : undefined,
})
