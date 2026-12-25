import { useState } from 'react'
import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'
import type { FindingActions } from './findingActions'
import { FindingsTable } from './FindingsTable'
import { filterFindings, type FindingFilter } from './findingRules'

export function SopDeductions(actions: FindingActions) {
  const { sopFindings } = useWarehouseStaff()
  const [filter, setFilter] = useState<FindingFilter>({
    search: '',
    department: 'All',
    status: 'All',
  })
  const departments = [...new Set(sopFindings.map((finding) => finding.department))]
  const change = (values: Partial<FindingFilter>) =>
    setFilter((current) => ({ ...current, ...values }))

  return (
    <div className="ws-sop-deductions-content ws-fade-in">
      <WarehouseStaffPanel
        title="Audit deduction ledger"
        description="Deductions stay in the audit history even after correction. Verified restoration is recorded separately."
      >
        <div className="ws-sop-filter-bar">
          <div className="ws-sop-search-input-wrap">
            <span className="ws-sop-search-icon">⌕</span>
            <input
              type="text"
              placeholder="Search finding, zone or criterion…"
              value={filter.search}
              onChange={(e) => change({ search: e.target.value })}
              className="ws-sop-search-input"
            />
          </div>

          <select
            className="ws-sop-select"
            value={filter.department}
            onChange={(e) => change({ department: e.target.value })}
            aria-label="Filter by department"
          >
            <option value="All">All departments ▾</option>
            {departments.map((department) => (
              <option key={department} value={department}>
                {department}
              </option>
            ))}
          </select>

          <select
            className="ws-sop-select"
            value={filter.status}
            onChange={(e) => change({ status: e.target.value as FindingFilter['status'] })}
            aria-label="Filter by status"
          >
            <option value="All">All statuses ▾</option>
            <option value="Critical">Critical</option>
            <option value="Assigned">Assigned</option>
            <option value="Warning">Warning</option>
            <option value="Awaiting admin review">Awaiting review</option>
            <option value="Verified correction">Verified correction</option>
          </select>
        </div>

        <FindingsTable
          findings={filterFindings(sopFindings, filter)}
          firstColumn="FINDING / CRITERION"
          emptyText="No matching findings."
          {...actions}
        />
      </WarehouseStaffPanel>
    </div>
  )
}
