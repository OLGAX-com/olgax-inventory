import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import {
  auditEventTypes,
  auditPeriodLabels,
  auditPeriods,
  auditTypeLabels,
  type AuditFilters,
} from '../types/auditTypes'
import { AdminIcon } from './AdminIcon'

/** The API refuses a longer search text (AuditEventController). */
const searchLimit = 200

export function AuditFilterBar({
  filters,
  theme,
  disabled = false,
  onChange,
}: {
  filters: AuditFilters
  theme: DashboardTheme
  disabled?: boolean
  onChange: (filters: AuditFilters) => void
}) {
  return (
    <section className="av-audit-filters" aria-labelledby="admin-audit-filter-title">
      <h2 id="admin-audit-filter-title">Filter audit events</h2>
      <div className="av-audit-filter-controls">
        <label className="av-audit-search">
          <AdminIcon name="auditSearch" theme={theme} />
          <span className="av-dashboard-sr-only">
            Search audit events by actor, record ID, action or entity
          </span>
          <input
            type="search"
            placeholder="Search actor, record ID, action or entity"
            maxLength={searchLimit}
            value={filters.search}
            disabled={disabled}
            onChange={(event) => onChange({ ...filters, search: event.target.value })}
          />
        </label>
        <label className="av-audit-select">
          <AdminIcon name="auditFilter" theme={theme} />
          <span className="av-dashboard-sr-only">Audit event type</span>
          <select
            disabled={disabled}
            value={filters.type}
            onChange={(event) =>
              onChange({ ...filters, type: event.target.value as AuditFilters['type'] })
            }
          >
            <option value="">All Events</option>
            {auditEventTypes.map((type) => (
              <option key={type} value={type}>
                {auditTypeLabels[type]}
              </option>
            ))}
          </select>
        </label>
        <label className="av-audit-select">
          <AdminIcon name="auditFilter" theme={theme} />
          <span className="av-dashboard-sr-only">Audit time period</span>
          <select
            disabled={disabled}
            value={filters.period}
            onChange={(event) =>
              onChange({ ...filters, period: event.target.value as AuditFilters['period'] })
            }
          >
            {auditPeriods.map((period) => (
              <option key={period} value={period}>
                {auditPeriodLabels[period]}
              </option>
            ))}
          </select>
        </label>
      </div>
    </section>
  )
}
