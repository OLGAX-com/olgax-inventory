import { useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import type { AdminLocation } from '../types/locationTypes'
import { reportPeriods, type ReportFilters, type ReportFormat } from '../types/reportTypes'
import { hasErrors, type FieldErrors } from '../utils/fieldErrors'
import { moveFocus } from '../utils/popups'
import { validateReportRange } from '../utils/reports'
import { AccessErrors, AccessField, AdminDialog } from './AccessUI'

/** The small windows below the filter buttons. */
function OptionDialog({
  kind,
  title,
  subtitle,
  note,
  position,
  onClose,
  children,
}: {
  kind: 'period' | 'locations' | 'formats'
  title: string
  subtitle: string
  note: string
  position: CSSProperties
  onClose: () => void
  children: ReactNode
}) {
  return (
    <AdminDialog
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      style={position}
      className={`av-report-options av-report-options--${kind}`}
    >
      <div className="av-report-option-list" onKeyDown={(event) => moveFocus(event, 'wrap')}>
        {children}
      </div>
      <p>{note}</p>
      <button
        type="button"
        className="av-dashboard-sr-only av-report-option-close"
        onClick={onClose}
      >
        Close options
      </button>
    </AdminDialog>
  )
}

function OptionButton({
  selected,
  onClick,
  children,
}: {
  selected: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick}>
      {children}
      {selected && <span aria-hidden="true"> ✓</span>}
    </button>
  )
}

type OptionProps = { position: CSSProperties; onClose: () => void }

export function ReportPeriodOptions({
  selected,
  onChoose,
  onCustom,
  ...dialog
}: OptionProps & {
  selected: ReportFilters['period']
  onChoose: (period: ReportFilters['period']) => void
  onCustom: () => void
}) {
  return (
    <OptionDialog
      kind="period"
      title="Reporting Period"
      subtitle="Select a period for the report"
      note="Custom dates open a separate range form."
      {...dialog}
    >
      {reportPeriods
        .filter((period) => period !== 'custom')
        .map((period) => (
          <OptionButton
            key={period}
            selected={selected === period}
            onClick={() => onChoose(period)}
          >
            Last {period} Days
          </OptionButton>
        ))}
      <button type="button" onClick={onCustom}>
        Custom Date Range <span aria-hidden="true">→</span>
      </button>
    </OptionDialog>
  )
}

export function ReportLocationOptions({
  selected,
  locations,
  onChoose,
  ...dialog
}: OptionProps & {
  selected: string
  locations: AdminLocation[]
  onChoose: (locationId: string) => void
}) {
  return (
    <OptionDialog
      kind="locations"
      title="Report Locations"
      subtitle={`Only the ${locations.length} active company locations`}
      note="Storage is grouped under its parent branch."
      {...dialog}
    >
      <OptionButton selected={!selected} onClick={() => onChoose('')}>
        All {locations.length} Active Locations
      </OptionButton>
      {locations.map((location) => (
        <OptionButton
          key={location.id}
          selected={selected === location.id}
          onClick={() => onChoose(location.id)}
        >
          {location.name}
        </OptionButton>
      ))}
    </OptionDialog>
  )
}

const formats: { format: ReportFormat; description: string }[] = [
  { format: 'PDF', description: 'Formatted report with charts & KPI summary' },
  { format: 'CSV', description: 'Tabular report values for further analysis' },
]

export function ReportFormatOptions({
  onChoose,
  ...dialog
}: OptionProps & { onChoose: (format: ReportFormat) => void }) {
  return (
    <OptionDialog
      kind="formats"
      title="Export Report"
      subtitle="Choose a report export format."
      note="Demo: export actions show a preview only."
      {...dialog}
    >
      {formats.map(({ format, description }) => (
        <button type="button" key={format} onClick={() => onChoose(format)}>
          <strong>{format}</strong>
          <small>{description}</small>
        </button>
      ))}
    </OptionDialog>
  )
}

export function ReportCustomRange({
  filters,
  onClose,
  onApply,
}: {
  filters: ReportFilters
  onClose: () => void
  onApply: (range: { start: string; end: string }) => void
}) {
  const [start, setStart] = useState(filters.start)
  const [end, setEnd] = useState(filters.end)
  const [errors, setErrors] = useState<FieldErrors>({})
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const invalid = validateReportRange(start, end)
    setErrors(invalid)
    if (!hasErrors(invalid)) onApply({ start, end })
  }
  return (
    <AdminDialog
      title="Custom Date Range"
      subtitle="Choose reporting start and end dates."
      onClose={onClose}
      className="av-report-custom"
    >
      <form noValidate onSubmit={submit}>
        <AccessErrors errors={errors} />
        <AccessField
          label="Start Date"
          required
          type="date"
          autoFocus
          value={start}
          error={errors.start}
          onChange={setStart}
        />
        <AccessField
          label="End Date"
          required
          type="date"
          value={end}
          error={errors.end}
          onChange={setEnd}
        />
        <p>Date range must be valid. Fictional demo data only.</p>
        <div className="av-access-dialog-actions">
          <button type="button" className="av-access-cancel" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="av-access-primary">
            Apply Range
          </button>
        </div>
      </form>
    </AdminDialog>
  )
}
