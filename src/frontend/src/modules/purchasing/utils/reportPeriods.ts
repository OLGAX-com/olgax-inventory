// Report periods offered in Reports and Settings. The server accepts the list in
// PurchasingPreferenceOptions.cs. purchasing-limits.test.ts fails if the two lists differ.
export const REPORT_PERIOD_DAYS = [30, 90, 180, 365] as const
export type ReportPeriodDays = (typeof REPORT_PERIOD_DAYS)[number]
export const DEFAULT_REPORT_PERIOD_DAYS: ReportPeriodDays = 90
