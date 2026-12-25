export type FieldErrors = Record<string, string[]>

const statusMessages: Record<number, string> = {
  400: 'The request is not valid. Check the details and try again.',
  401: 'Your session has expired. Please sign in again.',
  403: 'Your account does not have permission for this action.',
  404: 'The requested record was not found.',
  409: 'This record has changed. Reload it and try again.',
  429: 'Too many requests. Please wait a moment and try again.',
  503: 'The Purchasing service is temporarily unavailable. Please try again.',
}

// ASP.NET Core adds these titles itself. They do not tell the user what to do.
const frameworkTitles = [
  'Bad Request',
  'Unauthorized',
  'Forbidden',
  'Not Found',
  'Conflict',
  'Service Unavailable',
  'One or more validation errors occurred.',
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function readFieldErrors(value: unknown): FieldErrors {
  if (!isRecord(value)) return {}
  const fields = Object.entries(value).filter(
    (entry): entry is [string, string[]] =>
      Array.isArray(entry[1]) && entry[1].every((message) => typeof message === 'string'),
  )
  // A "$." key means the JSON could not be read. Its text contains internal C# type names.
  return fields.some(([field]) => field.startsWith('$')) ? {} : Object.fromEntries(fields)
}

function fallbackMessage(status: number): string {
  if (statusMessages[status]) return statusMessages[status]
  return status >= 500
    ? 'The Purchasing service could not complete the request. Please try again.'
    : `Purchasing request failed (${status}).`
}

/**
 * Turns any API error body into one user message plus field errors.
 * Some controllers send { message } and others send ProblemDetails, so both are supported.
 */
export function readApiError(
  status: number,
  body: unknown,
): { message: string; errors: FieldErrors } {
  // Except for a planned 503 answer, server error text can contain internal details.
  if (!isRecord(body) || (status >= 500 && status !== 503))
    return { message: fallbackMessage(status), errors: {} }

  const errors = readFieldErrors(body.errors)
  const title = readText(body.title)
  const message =
    readText(body.message) ||
    Object.values(errors).flat().join(' ') ||
    readText(body.detail) ||
    (frameworkTitles.includes(title) ? '' : title) ||
    fallbackMessage(status)
  return { message, errors }
}
