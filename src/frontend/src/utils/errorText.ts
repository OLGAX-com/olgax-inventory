/** Reads the message of a caught error. JavaScript can also throw values that are not errors. */
export function errorText(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}
