import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type WarehouseException } from '../data/warehouseStore'
import { ResolveExceptionModal, WarehouseConfirmModal } from '../components/WarehousePopups'
import { downloadWarehouseCsv } from '../utils/warehouseExport'

export function ExceptionsPage() {
  const { exceptions, addExceptionNote, isRealMode } = useWarehouse()

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('All')
  const [priorityFilter, setPriorityFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [zoneFilter, setZoneFilter] = useState('All')
  const [selectedId, setSelectedId] = useState<string>(exceptions[0]?.id || '')
  const [noteInput, setNoteInput] = useState('')
  const [caseStatus, setCaseStatus] = useState<'Open' | 'Investigating' | 'Resolved'>('Investigating')
  const [nextAction, setNextAction] = useState('Review receiving logs')
  const [resolveModalExc, setResolveModalExc] = useState<WarehouseException | null>(null)
  const [notice, setNotice] = useState<{ title: string; desc: string } | null>(null)

  const filtered = useMemo(() => {
    return exceptions.filter((e) => {
      const mSearch =
        search === '' ||
        e.id.toLowerCase().includes(search.toLowerCase()) ||
        e.product.toLowerCase().includes(search.toLowerCase()) ||
        e.reportedBy.toLowerCase().includes(search.toLowerCase())
      const mType = typeFilter === 'All' || e.type === typeFilter
      const mPri = priorityFilter === 'All' || e.severity === priorityFilter
      const mStat = statusFilter === 'All' || e.status === statusFilter
      const mZone = zoneFilter === 'All' || e.zone.includes(zoneFilter)
      return mSearch && mType && mPri && mStat && mZone
    })
  }, [exceptions, search, typeFilter, priorityFilter, statusFilter, zoneFilter])

  const selectedExc = filtered.find((e) => e.id === selectedId) || filtered[0]

  const openCount = exceptions.filter((e) => e.status !== 'Resolved').length
  const criticalCount = exceptions.filter((e) => e.severity === 'High' && e.status !== 'Resolved').length
  const resolvedCount = exceptions.filter((e) => e.status === 'Resolved').length

  const resetFilters = () => {
    setSearch('')
    setTypeFilter('All')
    setPriorityFilter('All')
    setStatusFilter('All')
    setZoneFilter('All')
  }

  const handleSaveNotes = async () => {
    if (!selectedExc) return
    const text = noteInput.trim() || (isRealMode ? '' : selectedExc.notes)
    if (!text) return
    if (await addExceptionNote(selectedExc.id, text) === false) return
    setNoteInput('')
    setNotice({
      title: 'Investigation Notes Saved',
      desc: isRealMode ? 'Your note was saved.' : `Updated investigation notes and next action ("${nextAction}") for ${selectedExc.id}.`,
    })
  }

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
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => {
              downloadWarehouseCsv(
                `warehouse-exceptions-${new Date().toISOString().slice(0, 10)}.csv`,
                ['ID', 'SKU', 'Product', 'Zone', 'Type', 'Severity', 'Qty', 'Reported By', 'Date', 'Status', 'Notes'],
                filtered.map((e) => [e.id, e.sku, e.product, e.zone, e.type, e.severity, e.qty, e.reportedBy, e.reportedDate, e.status, e.notes])
              )
              setNotice({ title: 'Exception Records Exported', desc: 'Exception register exported to CSV.' })
            }}
          >
            <WarehouseIcon name="download" size={14} />
            <span>Export Records</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards (Figma 782:32028) */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Total Exceptions</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue">
              <WarehouseIcon name="exceptions" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{isRealMode ? exceptions.length : exceptions.length + 34}</span></div>
          <span className="wm-metric-foot">Recorded discrepancy & damage cases</span>
        </div>
        <div className="wm-metric-card wm-metric-card--amber">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Open Issues</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--amber">
              <WarehouseIcon name="clock" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{(isRealMode ? openCount : openCount + 9)}</span></div>
          <span className="wm-metric-foot">Pending manager review or action</span>
        </div>
        <div className="wm-metric-card wm-metric-card--red">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Critical Issues</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--red">
              <WarehouseIcon name="alert" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{String((isRealMode ? criticalCount : criticalCount + 2)).padStart(2, '0')}</span></div>
          <span className="wm-metric-foot">High-severity temperature or expiry</span>
        </div>
        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Resolved</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green">
              <WarehouseIcon name="check" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{(isRealMode ? resolvedCount : resolvedCount + 25)}</span></div>
          <span className="wm-metric-foot">Closed & approved investigations</span>
        </div>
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
          <select className="wm-select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="All">Type</option>
            <option value="Damaged in transit">Damaged in transit</option>
            <option value="Expiry within 48h">Expiry within 48h</option>
            <option value="Temperature break">Temperature break</option>
          </select>
          <select className="wm-select" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
            <option value="All">Priority</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
          <select className="wm-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="All">Status</option>
            <option value="Open">Open</option>
            <option value="Investigating">Investigating</option>
            <option value="Resolved">Resolved</option>
          </select>
          <button type="button" className="wm-btn wm-btn--tint" onClick={resetFilters}>
            Reset Filters
          </button>
        </div>

        <div className="wm-table-wrap">
          <table className="wm-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Issue / Product</th>
                <th>Reported From</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Date</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {isRealMode && filtered.length === 0 && <tr><td className="wm-empty-cell" colSpan={7}>No exceptions match this view.</td></tr>}
              {filtered.map((exc) => (
                <tr
                  key={exc.id}
                  className={selectedExc?.id === exc.id ? 'wm-row--selected' : ''}
                  onClick={() => {
                    setSelectedId(exc.id)
                    setCaseStatus(exc.status)
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <td><strong className="wm-text-primary">{exc.id}</strong></td>
                  <td><strong>{exc.type} · {exc.product}</strong></td>
                  <td className="wm-td-muted">{exc.reportedBy}</td>
                  <td>
                    <span
                      className={`wm-status-pill ${
                        exc.severity === 'High'
                          ? 'wm-status-pill--error'
                          : exc.severity === 'Medium'
                          ? 'wm-status-pill--pending'
                          : 'wm-status-pill--blue'
                      }`}
                    >
                      {exc.severity}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`wm-status-pill ${
                        exc.status === 'Resolved'
                          ? 'wm-status-pill--resolved'
                          : exc.status === 'Investigating'
                          ? 'wm-status-pill--blue'
                          : 'wm-status-pill--pending'
                      }`}
                    >
                      {exc.status}
                    </span>
                  </td>
                  <td className="wm-td-muted">{exc.reportedDate}</td>
                  <td>
                    <span className="wm-link-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <WarehouseIcon name="eye" size={14} /> View
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Inline Selected Exception Details + Investigation & Resolution (Figma 782:32028) */}
      {selectedExc && (
        <div className="wm-two-col">
          <section className="wm-card">
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Selected Exception Details</h3>
              <strong className="wm-text-primary wm-d-block" style={{ marginTop: '8px', fontSize: '14px' }}>
                {selectedExc.id} • {selectedExc.type}
              </strong>
              <small className="wm-text-amber wm-d-block" style={{ fontWeight: 600, marginTop: '2px' }}>
                {selectedExc.status} • {selectedExc.severity} Priority
              </small>
            </div>

            <div className="wm-kv-table">
              <div className="wm-kv-row"><span>Reported By</span><strong>{selectedExc.reportedBy}</strong></div>
              <div className="wm-kv-row"><span>Storage Location</span><strong>Central Warehouse — {selectedExc.zone}</strong></div>
              <div className="wm-kv-row"><span>Reported Date</span><strong>{selectedExc.reportedDate}</strong></div>
              <div className="wm-kv-row"><span>Product / SKU</span><strong>{selectedExc.product} • {selectedExc.sku}</strong></div>
              <div className="wm-kv-row"><span>Affected Quantity</span><strong>{selectedExc.qty} units</strong></div>
              <div className="wm-kv-row"><span>Action Required</span><strong>{selectedExc.actionRequired}</strong></div>
            </div>

            <span className="wm-td-muted" style={{ marginTop: 'auto' }}>
              Read-only case information. No direct stock editing.
            </span>
          </section>

          <section className="wm-card">
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Investigation & Resolution</h3>
              <p>Record findings and follow-ups without opening another screen.</p>
            </div>

            <div className="wm-field">
              <label>INVESTIGATION NOTES</label>
              <textarea
                rows={3}
                className="wm-textarea"
                placeholder={selectedExc.notes}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
              />
            </div>

            <div className="wm-form-grid-2">
              <div className="wm-field">
                <label>CASE STATUS</label>
                <select
                  className="wm-select"
                  disabled={isRealMode} value={isRealMode ? selectedExc.status : caseStatus}
                  onChange={(e) => setCaseStatus(e.target.value as 'Open' | 'Investigating' | 'Resolved')}
                >
                  <option value="Investigating">Investigating</option>
                  <option value="Open">Open</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </div>
              <div className="wm-field">
                <label>NEXT ACTION</label>
                <input
                  className="wm-input"
                  readOnly={isRealMode} value={isRealMode ? selectedExc.actionRequired : nextAction}
                  onChange={(e) => setNextAction(e.target.value)}
                />
              </div>
            </div>

            <span className="wm-td-muted">Inventory corrections require approved stock adjustments.</span>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: 'auto' }}>
              {selectedExc.status !== 'Resolved' && (
                <button
                  type="button"
                  className="wm-btn wm-btn--outline"
                  onClick={() => setResolveModalExc(selectedExc)}
                >
                  Mark Resolved
                </button>
              )}
              <button
                type="button"
                className="wm-btn wm-btn--tint"
                onClick={handleSaveNotes}
              >
                Save Notes
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Bottom Exception Handling Workflow Bar */}
      <section className="wm-card" style={{ padding: '16px 20px' }}>
        <strong style={{ fontSize: '14px' }}>Exception handling workflow</strong>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', fontSize: '12px', color: 'var(--wm-text-secondary)' }}>
          <span>Reported &nbsp;→&nbsp; Investigating &nbsp;→&nbsp; Follow-up &nbsp;→&nbsp; Resolved</span>
          <span className="wm-td-muted">Keep decisions and notes in the audit history.</span>
        </div>
      </section>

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
