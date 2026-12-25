import { matchesSearch } from '../../../utils/search'
import { useCaseForm } from '../components/exceptions/useCaseForm'
import { useMemo, useState } from 'react'
import { useInstructionForm } from '../components/exceptions/useInstructionForm'
import { MetricCard } from '../components/MetricCard'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { ResolveExceptionModal, WarehouseConfirmModal } from '../components/WarehousePopups'
import { useWarehouse } from '../data/warehouseStore'
import type { PageNotice, WarehouseException } from '../types/warehouseTypes'
import { datedFileName, downloadWarehouseCsv } from '../utils/warehouseExport'
import { InstructionModal } from '../components/exceptions/InstructionModal'
import { InvestigationForm } from '../components/exceptions/InvestigationForm'
import { CaseDetails } from '../components/exceptions/CaseDetails'
import { ExceptionTable } from '../components/exceptions/ExceptionTable'

export function ExceptionsPage() {
  const { exceptions, products, createManagerInstruction, isRealMode } = useWarehouse()

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('All')
  const [priorityFilter, setPriorityFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [selectedId, setSelectedId] = useState<string>(exceptions[0]?.id || '')
  const [resolveModalExc, setResolveModalExc] = useState<WarehouseException | null>(null)
  const [notice, setNotice] = useState<PageNotice | null>(null)

  const filtered = useMemo(() => {
    return exceptions.filter((e) => {
      const mSearch = matchesSearch(search, [e.id, e.product, e.reportedBy])
      const mType = typeFilter === 'All' || e.type === typeFilter
      const mPri = priorityFilter === 'All' || e.severity === priorityFilter
      const mStat = statusFilter === 'All' || e.status === statusFilter
      return mSearch && mType && mPri && mStat
    })
  }, [exceptions, search, typeFilter, priorityFilter, statusFilter])

  const selectedExc = filtered.find((e) => e.id === selectedId) || filtered[0]

  const caseForm = useCaseForm(selectedExc, setNotice)

  const openCount = exceptions.filter((e) => e.status !== 'Resolved').length
  const criticalCount = exceptions.filter(
    (e) => e.severity === 'High' && e.status !== 'Resolved',
  ).length
  const resolvedCount = exceptions.filter((e) => e.status === 'Resolved').length

  const resetFilters = () => {
    setSearch('')
    setTypeFilter('All')
    setPriorityFilter('All')
    setStatusFilter('All')
  }

  const instruction = useInstructionForm({ createManagerInstruction, setNotice })

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <span className="wm-eyebrow">CENTRAL WAREHOUSE / EXCEPTIONS</span>
          <h2>Warehouse Exceptions</h2>
          <p>Monitor reported issues, view details and investigate cases on one page.</p>
        </div>
        <div className="wm-page-header-actions">
          <button
            type="button"
            className="wm-btn wm-btn--primary wm-btn--sm"
            onClick={() => instruction.open(selectedExc?.product || products[0]?.name || '')}
          >
            Issue Staff Instruction
          </button>
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => {
              downloadWarehouseCsv(
                datedFileName('warehouse-exceptions'),
                [
                  'ID',
                  'SKU',
                  'Product',
                  'Zone',
                  'Type',
                  'Severity',
                  'Qty',
                  'Reported By',
                  'Date',
                  'Status',
                  'Notes',
                ],
                filtered.map((e) => [
                  e.id,
                  e.sku,
                  e.product,
                  e.zone,
                  e.type,
                  e.severity,
                  e.qty,
                  e.reportedBy,
                  e.reportedDate,
                  e.status,
                  e.notes,
                ]),
              )
              setNotice({
                title: 'Exception Records Exported',
                desc: 'Exception register exported to CSV.',
              })
            }}
          >
            <WarehouseIcon name="download" size={14} />
            <span>Export Records</span>
          </button>
        </div>
      </div>

      <div className="wm-metrics-grid">
        <MetricCard
          tone="blue"
          title="Total Exceptions"
          value={isRealMode ? exceptions.length : exceptions.length + 34}
          foot="Recorded discrepancy & damage cases"
          icon="exceptions"
        />
        <MetricCard
          tone="amber"
          title="Open Issues"
          value={isRealMode ? openCount : openCount + 9}
          foot="Pending manager review or action"
          icon="clock"
        />
        <MetricCard
          tone="red"
          title="Critical Issues"
          value={String(isRealMode ? criticalCount : criticalCount + 2).padStart(2, '0')}
          foot="High-severity temperature or expiry"
          icon="alert"
        />
        <MetricCard
          tone="green"
          title="Resolved"
          value={isRealMode ? resolvedCount : resolvedCount + 25}
          foot="Closed & approved investigations"
          icon="check"
        />
      </div>

      {/* Exception Register & Filters */}
      <section className="wm-card">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Exception Register</h3>
          <p>Select a case to inspect its details and investigation notes below.</p>
        </div>

        <div className="wm-filter-grid--5 wm-filter-grid">
          <div className="wm-search-wrap">
            <WarehouseIcon name="search" size={14} className="wm-search-icon" />
            <input
              type="text"
              placeholder="Search ID, product, reporter…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="wm-select"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="All">Type</option>
            <option value="Damaged in transit">Damaged in transit</option>
            <option value="Expiry within 48h">Expiry within 48h</option>
            <option value="Temperature break">Temperature break</option>
          </select>
          <select
            className="wm-select"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
          >
            <option value="All">Priority</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
          <select
            className="wm-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="All">Status</option>
            <option value="Open">Open</option>
            <option value="Investigating">Investigating</option>
            <option value="Resolved">Resolved</option>
          </select>
          <button type="button" className="wm-btn wm-btn--tint" onClick={resetFilters}>
            Reset Filters
          </button>
        </div>

        <ExceptionTable
          filtered={filtered}
          selectedExc={selectedExc}
          setSelectedId={setSelectedId}
        />
      </section>

      {selectedExc && (
        <div className="wm-two-col">
          <CaseDetails selectedExc={selectedExc} />

          <InvestigationForm
            selectedExc={selectedExc}
            caseForm={caseForm}
            setResolveModalExc={setResolveModalExc}
          />
        </div>
      )}

      {/* Bottom Exception Handling Workflow Bar */}
      <section className="wm-card" style={{ padding: '16px 20px' }}>
        <strong style={{ fontSize: '14px' }}>Exception handling workflow</strong>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            fontSize: '12px',
            color: 'var(--wm-text-secondary)',
          }}
        >
          <span>
            Reported &nbsp;→&nbsp; Investigating &nbsp;→&nbsp; Follow-up &nbsp;→&nbsp; Resolved
          </span>
          <span className="wm-td-muted">Keep decisions and notes in the audit history.</span>
        </div>
      </section>

      {instruction.isOpen && <InstructionModal instruction={instruction} />}

      {resolveModalExc && (
        <ResolveExceptionModal
          exception={resolveModalExc}
          onClose={() => setResolveModalExc(null)}
        />
      )}

      {notice && (
        <WarehouseConfirmModal
          title={notice.title}
          description={notice.desc}
          badgeText="Saved"
          backLabel="Done"
          onClose={() => setNotice(null)}
        />
      )}
    </div>
  )
}
