import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type WarehouseException } from '../data/warehouseDemo'
import {
  ResolveExceptionModal,
  WarehouseConfirmModal,
} from '../components/WarehousePopups'

export function ExceptionsPage() {
  const { exceptions, addExceptionNote } = useWarehouse()

  const [filterSeverity, setFilterSeverity] = useState<string>('All')
  const [selectedForResolve, setSelectedForResolve] = useState<WarehouseException | null>(null)
  const [selectedForNote, setSelectedForNote] = useState<WarehouseException | null>(null)
  const [noteText, setNoteText] = useState('')
  const [noteNotice, setNoteNotice] = useState<{ title: string; desc: string } | null>(null)

  const filtered = useMemo(() => {
    if (filterSeverity === 'All') return exceptions
    if (filterSeverity === 'Resolved') return exceptions.filter((e) => e.status === 'Resolved')
    if (filterSeverity === 'Open') return exceptions.filter((e) => e.status !== 'Resolved')
    return exceptions.filter((e) => e.severity === filterSeverity)
  }, [exceptions, filterSeverity])

  const openCount = exceptions.filter((e) => e.status !== 'Resolved').length
  const highCount = exceptions.filter((e) => e.severity === 'High' && e.status !== 'Resolved').length
  const resolvedCount = exceptions.filter((e) => e.status === 'Resolved').length

  const handleSaveNote = () => {
    if (!selectedForNote || !noteText.trim()) return
    addExceptionNote(selectedForNote.id, noteText.trim())
    setSelectedForNote(null)
    setNoteText('')
    setNoteNotice({
      title: 'Notes Saved to Exception Case',
      desc: `Investigation comment logged to ${selectedForNote.id}.`,
    })
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <h2>Warehouse Exceptions & Discrepancies</h2>
          <p>Damaged pallet arrivals, packaging breaks, cold-chain excursions and short-expiry alerts.</p>
        </div>
      </div>

      {/* KPI row */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--red">
          <span className="wm-metric-title">OPEN EXCEPTIONS</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">0{openCount}</span>
          </div>
          <span className="wm-metric-foot">Requiring manager inspection or vendor claim</span>
        </div>

        <div className="wm-metric-card wm-metric-card--red">
          <span className="wm-metric-title">CRITICAL SEVERITY</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">0{highCount}</span>
          </div>
          <span className="wm-metric-foot">Immediate quarantine required</span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <span className="wm-metric-title">RESOLVED THIS CYCLE</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">0{resolvedCount}</span>
          </div>
          <span className="wm-metric-foot">Supplier credit memos signed off</span>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="wm-status-tabs">
        {['All', 'Open', 'High', 'Medium', 'Low', 'Resolved'].map((tab) => (
          <button
            key={tab}
            type="button"
            className={`wm-tab-btn ${filterSeverity === tab ? 'active' : ''}`}
            onClick={() => setFilterSeverity(tab)}
          >
            {tab === 'High' ? 'Critical (High)' : tab}
          </button>
        ))}
      </div>

      {/* Exceptions List */}
      <div className="wm-exceptions-list">
        {filtered.map((exc) => (
          <div
            key={exc.id}
            className={`wm-exception-card ${
              exc.severity === 'High' && exc.status !== 'Resolved'
                ? 'wm-exception-card--high'
                : ''
            }`}
          >
            <div className="wm-exception-head">
              <div className="wm-exception-id-group">
                <span className="wm-sku-badge">{exc.id}</span>
                <span
                  className={`wm-badge-priority ${
                    exc.severity === 'High'
                      ? 'wm-badge-priority--urgent'
                      : exc.severity === 'Medium'
                      ? 'wm-badge-priority--standard'
                      : 'wm-badge-priority--low'
                  }`}
                >
                  {exc.severity} Severity
                </span>
                <span
                  className={`wm-status-pill ${
                    exc.status === 'Resolved'
                      ? 'wm-status-pill--active'
                      : exc.status === 'Investigating'
                      ? 'wm-status-pill--blue'
                      : 'wm-status-pill--error'
                  }`}
                >
                  {exc.status}
                </span>
              </div>
              <small className="wm-td-muted">{exc.reportedDate}</small>
            </div>

            <div className="wm-exception-body">
              <div>
                <h4>
                  {exc.product} ({exc.sku})
                </h4>
                <p className="wm-exception-type">
                  <strong>Incident:</strong> {exc.type} · <strong>Location:</strong> {exc.zone}
                </p>
                <p className="wm-exception-notes">{exc.notes}</p>
              </div>

              <div className="wm-exception-qty-box">
                <span>Affected Quantity</span>
                <strong>{exc.qty} units</strong>
                <small>Reported by {exc.reportedBy}</small>
              </div>
            </div>

            <div className="wm-exception-foot">
              <div className="wm-exception-action-required">
                <strong>Action Required:</strong>
                <span>{exc.actionRequired}</span>
              </div>

              <div className="wm-exception-btn-group">
                <button
                  type="button"
                  className="wm-btn wm-btn--outline wm-btn--xs"
                  onClick={() => {
                    setSelectedForNote(exc)
                    setNoteText('')
                  }}
                >
                  <WarehouseIcon name="edit" size={13} />
                  <span>Add Note</span>
                </button>
                {exc.status !== 'Resolved' && (
                  <button
                    type="button"
                    className="wm-btn wm-btn--primary wm-btn--xs"
                    onClick={() => setSelectedForResolve(exc)}
                  >
                    Resolve Case →
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Resolve Modal */}
      {selectedForResolve && (
        <ResolveExceptionModal
          exception={selectedForResolve}
          onClose={() => setSelectedForResolve(null)}
        />
      )}

      {/* Add Note Modal */}
      {selectedForNote && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setSelectedForNote(null)}
        >
          <div className="wm-modal-card wm-modal-card--sm" role="dialog" aria-label="Add Case Note">
            <button
              type="button"
              className="wm-modal-close"
              onClick={() => setSelectedForNote(null)}
              aria-label="Close"
            >
              ×
            </button>
            <div className="wm-modal-icon-badge">📝</div>
            <h2>Log Investigation Note — {selectedForNote.id}</h2>
            <p className="wm-modal-sub">{selectedForNote.product}</p>

            <label className="wm-label wm-mt-3">
              NOTE / FINDING *
              <textarea
                rows={3}
                placeholder="Enter inspection update or vendor response..."
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                className="wm-textarea"
                autoFocus
              />
            </label>

            <div className="wm-modal-btn-row">
              <button
                type="button"
                className="wm-btn wm-btn--outline"
                onClick={() => setSelectedForNote(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="wm-btn wm-btn--primary"
                onClick={handleSaveNote}
              >
                Save Note to Case
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Note Notice */}
      {noteNotice && (
        <WarehouseConfirmModal
          title={noteNotice.title}
          description={noteNotice.desc}
          badgeText="Saved"
          onClose={() => setNoteNotice(null)}
        />
      )}
    </div>
  )
}
