// Report periods offered in Reports and Settings. The server accepts the list in
// PurchasingPreferenceOptions.cs. purchasing-limits.test.ts fails if the two lists differ.
export const REPORT_PERIOD_DAYS = [30, 90, 180, 365] as const
export type ReportPeriodDays = (typeof REPORT_PERIOD_DAYS)[number]
export const DEFAULT_REPORT_PERIOD_DAYS: ReportPeriodDays = 90

/** First date of a report. Record dates are saved in UTC, so the calculation also uses UTC. */
export function reportPeriodStart(periodDays: number | null, todayUtc: string): string | undefined {
  if (periodDays === null) return undefined
  const start = new Date(`${todayUtc}T00:00:00Z`)
  start.setUTCDate(start.getUTCDate() - periodDays)
  return start.toISOString().slice(0, 10)
}
