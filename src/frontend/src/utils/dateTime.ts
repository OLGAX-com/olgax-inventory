const dateTimeOptions: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZoneName: 'short',
}

/** Formats a UTC timestamp in the browser's local zone, including its zone label. */
export function formatLocalDateTime(value: string, timeZone?: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Invalid date'
  return new Intl.DateTimeFormat('en-GB', {
    ...dateTimeOptions,
    ...(timeZone ? { timeZone } : {}),
  }).format(date)
}

/** Converts a stored UTC timestamp to the local wall-clock value accepted by datetime-local. */
export function utcToLocalDateTimeInput(value: string | null): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

/** Converts a datetime-local wall-clock value to a UTC ISO timestamp. */
export function localDateTimeInputToUtc(value: string): string | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/** Keeps the exact stored timestamp when an edit leaves its displayed expiry untouched. */
export function preserveUnchangedDateTimeUtc(
  originalUtc: string | null,
  originalInput: string,
  currentInput: string,
): string | null {
  return currentInput === originalInput ? originalUtc : localDateTimeInputToUtc(currentInput)
}

/** Current time as shown in lists, for example "09:05 am". */
export function currentClockTime(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}
