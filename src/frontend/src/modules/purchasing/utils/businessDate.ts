// Business dates follow Sri Lankan time. The API uses the same rule in BusinessCalendar.cs.
const BUSINESS_TIME_ZONE = 'Asia/Colombo'

/** Returns the current business date as YYYY-MM-DD, the format of a date input. */
export function businessToday(now = new Date()): string {
  // The Swedish date format is YYYY-MM-DD. toISOString() would return the UTC date instead.
  return new Intl.DateTimeFormat('sv-SE', { timeZone: BUSINESS_TIME_ZONE }).format(now)
}
