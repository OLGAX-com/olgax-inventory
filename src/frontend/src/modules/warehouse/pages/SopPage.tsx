import { useState } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { useWarehouse, type ManagerSopDeduction } from '../data/warehouseDemo'
import { WarehouseConfirmModal } from '../components/WarehousePopups'

export function SopPage() {
  const { sopScorecards, sopDeductions, submitSopRestorationSignoff } = useWarehouse()

  const [activeTab, setActiveTab] = useState<'overview' | 'deductions' | 'improvements' | 'warnings'>('overview')
  const [selectedDeduction, setSelectedDeduction] = useState<ManagerSopDeduction | null>(null)
  const [confirmNotice, setConfirmNotice] = useState<{ title: string; desc: string } | null>(null)

  const handleApproveRestoration = (ded: ManagerSopDeduction) => {
    submitSopRestorationSignoff(ded.id)
    setSelectedDeduction(null)
    setConfirmNotice({
      title: 'Restoration Signed Off',
      desc: `Manager sign-off completed for ${ded.criterion}. Sent to Operations Admin for mark recovery.`,
    })
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <span className="wm-tag-sub">WAREHOUSE MANAGER WORKSPACE / SOP</span>
          <h2>Warehouse SOP Audits & Compliance</h2>
          <p>
            Monitor department rubrics, review shift staff containment evidence, and authorize mark restorations.
          </p>
        </div>
      </div>

      {/* Audit context bar */}
      <div className="wm-sop-context-banner">
        <div>
          <strong>SOP-WH-019 · Central Operations Audit · 18 Nov 2026</strong>
          <small>Central Warehouse · 4 departments · 10 zones · 25 marks per department</small>
        </div>
        <span className="wm-badge-admin-verified">Admin Published</span>
      </div>

      {/* KPI row */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--blue">
          <span className="wm-metric-title">WAREHOUSE SOP SCORE</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val wm-text-primary">80 / 100</span>
          </div>
          <span className="wm-metric-foot">Official published score (Passing: 75+)</span>
        </div>

        <div className="wm-metric-card wm-metric-card--amber">
          <span className="wm-metric-title">STAFF EVIDENCE PENDING</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">01</span>
          </div>
          <span className="wm-metric-foot">Awaiting warehouse manager sign-off</span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <span className="wm-metric-title">VERIFIED RESTORATIONS</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val wm-text-green">+5 pts</span>
          </div>
          <span className="wm-metric-foot">Recovered after verified containment</span>
        </div>

        <div className="wm-metric-card wm-metric-card--red">
          <span className="wm-metric-title">OPEN WARNINGS</span>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val wm-text-red">03</span>
          </div>
          <span className="wm-metric-foot">2 critical findings · 1 hygiene warning</span>
        </div>
      </div>

      {/* SOP Tabs */}
      <div className="wm-status-tabs">
        <button
          type="button"
          className={`wm-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          Overview
        </button>
        <button
          type="button"
          className={`wm-tab-btn ${activeTab === 'deductions' ? 'active' : ''}`}
          onClick={() => setActiveTab('deductions')}
        >
          Mark Deductions ({sopDeductions.length})
        </button>
        <button
          type="button"
          className={`wm-tab-btn ${activeTab === 'improvements' ? 'active' : ''}`}
          onClick={() => setActiveTab('improvements')}
        >
          Verified Restorations (2)
        </button>
        <button
          type="button"
          className={`wm-tab-btn ${activeTab === 'warnings' ? 'active' : ''}`}
          onClick={() => setActiveTab('warnings')}
        >
          Warnings (3)
        </button>
      </div>

      {/* Tab 1: Overview */}
      {activeTab === 'overview' && (
        <div className="wm-fade-in">
          <div className="wm-section-box">
            <div className="wm-section-head">
              <div>
                <h3>Warehouse Department Scorecards</h3>
                <p>Rubric breakdown across 4 primary operations departments (25 marks each).</p>
              </div>
            </div>

            <div className="wm-scorecards-grid">
              {sopScorecards.map((card) => (
                <div key={card.department} className="wm-scorecard">
                  <div className="wm-scorecard-top">
                    <div className="wm-scorecard-title-group">
                      <span className="wm-scorecard-icon">{card.symbol}</span>
                      <div>
                        <h4>{card.department}</h4>
                        <small>{card.zones}</small>
                      </div>
                    </div>
                    <span
                      className={`wm-status-pill ${
                        card.status === 'Critical findings'
                          ? 'wm-status-pill--error'
                          : card.status === 'Improving'
                          ? 'wm-status-pill--active'
                          : card.status === 'Compliant'
                          ? 'wm-status-pill--blue'
                          : 'wm-status-pill--warning'
                      }`}
                    >
                      {card.status}
                    </span>
                  </div>

                  <div className="wm-scorecard-score-row">
                    <strong className="wm-scorecard-score">
                      {card.score} / {card.maxScore}
                    </strong>
                    <span className="wm-td-muted">
                      Base 25 − {card.deductions} ded. + {card.restored} restored
                    </span>
                  </div>

                  <p className="wm-scorecard-focus">
                    <strong>Focus:</strong> {card.keyFocus}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Manager Action Register */}
          <div className="wm-section-box">
            <div className="wm-section-head">
              <div>
                <h3>Manager Deduction Ledger & Sign-offs</h3>
                <p>Review staff evidence and authorize mark restoration claims to Admin.</p>
              </div>
            </div>

            <div className="wm-table-wrap">
              <table className="wm-table">
                <thead>
                  <tr>
                    <th>FINDING / CRITERION</th>
                    <th>DEPARTMENT / ZONE</th>
                    <th>MARKS</th>
                    <th>ASSIGNED STAFF</th>
                    <th>STATUS</th>
                    <th>ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {sopDeductions.map((ded) => (
                    <tr key={ded.id}>
                      <td>
                        <strong>{ded.criterion}</strong>
                        <small className="wm-d-block wm-td-muted">{ded.id}</small>
                      </td>
                      <td>
                        <strong>{ded.department}</strong>
                        <small className="wm-d-block wm-td-muted">{ded.zone}</small>
                      </td>
                      <td>
                        <strong className="wm-text-red">{ded.marksDeducted}</strong>
                      </td>
                      <td>{ded.assignedStaff}</td>
                      <td>
                        <span
                          className={`wm-status-pill ${
                            ded.status === 'Verified & Restored'
                              ? 'wm-status-pill--active'
                              : ded.status === 'Restoration Requested'
                              ? 'wm-status-pill--blue'
                              : ded.status === 'Warning'
                              ? 'wm-status-pill--warning'
                              : 'wm-status-pill--error'
                          }`}
                        >
                          {ded.status}
                        </span>
                      </td>
                      <td>
                        {ded.status === 'Restoration Requested' ? (
                          <button
                            type="button"
                            className="wm-btn wm-btn--primary wm-btn--xs"
                            onClick={() => setSelectedDeduction(ded)}
                          >
                            Sign Off Proof →
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="wm-btn wm-btn--outline wm-btn--xs"
                            onClick={() => setSelectedDeduction(ded)}
                          >
                            Inspect Details
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Deductions */}
      {activeTab === 'deductions' && (
        <div className="wm-section-box wm-fade-in">
          <div className="wm-section-head">
            <div>
              <h3>Audit Deduction Ledger</h3>
              <p>Historical audit deductions remain recorded; verified marks are tracked separately.</p>
            </div>
          </div>

          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>FINDING ID</th>
                  <th>CRITERION</th>
                  <th>DEPARTMENT</th>
                  <th>ZONE</th>
                  <th>MARKS</th>
                  <th>ASSIGNED STAFF</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {sopDeductions.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <strong>{d.id}</strong>
                    </td>
                    <td>{d.criterion}</td>
                    <td>{d.department}</td>
                    <td>{d.zone}</td>
                    <td>
                      <strong className="wm-text-red">{d.marksDeducted}</strong>
                    </td>
                    <td>{d.assignedStaff}</td>
                    <td>
                      <span className="wm-status-pill wm-status-pill--warning">{d.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Restorations */}
      {activeTab === 'improvements' && (
        <div className="wm-section-box wm-fade-in">
          <div className="wm-section-head">
            <div>
              <h3>Verified Marks Recovered (+5 pts)</h3>
              <p>Auditor approved mark restorations after shift worker containment was verified.</p>
            </div>
          </div>

          <div className="wm-improvements-list">
            <div className="wm-improvement-card">
              <div className="wm-improvement-top">
                <div>
                  <span className="wm-points-plus">+4 marks restored</span>
                  <h4>Bulk produce bins not clean (SOP-01)</h4>
                  <p>Vegetable & Fresh Foods · Produce Bay</p>
                </div>
                <span className="wm-status-pill wm-status-pill--active">Admin Verified</span>
              </div>
              <p className="wm-improvement-note">
                Nuwan Kumara washed and disinfected all 60 produce crates with food-safe spray.
              </p>
            </div>

            <div className="wm-improvement-card">
              <div className="wm-improvement-top">
                <div>
                  <span className="wm-points-plus">+2 marks restored</span>
                  <h4>Date thermal tags affixed to carton faces (SOP-03)</h4>
                  <p>Dry department · Zone C</p>
                </div>
                <span className="wm-status-pill wm-status-pill--active">Admin Verified</span>
              </div>
              <p className="wm-improvement-note">
                Roshan Silva verified and affixed printed expiry labels across 40 rice & flour cartons.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Warnings */}
      {activeTab === 'warnings' && (
        <div className="wm-section-box wm-fade-in">
          <div className="wm-section-head">
            <div>
              <h3>Active Compliance Warnings (3)</h3>
              <p>Critical observations requiring ongoing manager vigilance to prevent re-deduction.</p>
            </div>
          </div>

          <div className="wm-warnings-list">
            <div className="wm-warning-card wm-warning-card--critical">
              <div className="wm-warning-top">
                <span className="wm-badge-priority wm-badge-priority--urgent">Critical Warning</span>
                <strong>SOP-02 · Expiry monitoring in bulk bins</strong>
              </div>
              <p>
                Found softening produce in Bin A-04. Immediate disposal to quarantine cage required
                within 2 hours.
              </p>
              <small className="wm-td-muted">Assigned: Kapila Gamage · Zone A</small>
            </div>

            <div className="wm-warning-card wm-warning-card--critical">
              <div className="wm-warning-top">
                <span className="wm-badge-priority wm-badge-priority--urgent">Critical Warning</span>
                <strong>SOP-05 · Raw protein drip-tray containment</strong>
              </div>
              <p>
                Meat chiller drip tray missing overflow lining. Cross-contamination risk flagged.
              </p>
              <small className="wm-td-muted">Assigned: Samantha Fernando · Zone B</small>
            </div>

            <div className="wm-warning-card">
              <div className="wm-warning-top">
                <span className="wm-badge-priority wm-badge-priority--standard">Hygiene Warning</span>
                <strong>SOP-06 · Freezer -18°C temperature log record</strong>
              </div>
              <p>
                Morning manual log sheet incomplete on freezer door. Staff reminded to log twice daily.
              </p>
              <small className="wm-td-muted">Assigned: Sunil Fernando · Zone E</small>
            </div>
          </div>
        </div>
      )}

      {/* Deduction Detail / Sign-off Modal */}
      {selectedDeduction && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setSelectedDeduction(null)}
        >
          <div className="wm-modal-card" role="dialog" aria-label="SOP Deduction Sign-off">
            <button
              type="button"
              className="wm-modal-close"
              onClick={() => setSelectedDeduction(null)}
              aria-label="Close"
            >
              ×
            </button>

            <div className="wm-modal-title-row">
              <div className="wm-modal-icon-badge">📋</div>
              <div>
                <h2>SOP Finding Review & Sign-off</h2>
                <p className="wm-modal-sub">{selectedDeduction.criterion}</p>
              </div>
            </div>

            <div className="wm-callout-box">
              <div className="wm-callout-row">
                <span>Department:</span>
                <strong>{selectedDeduction.department}</strong>
              </div>
              <div className="wm-callout-row">
                <span>Location:</span>
                <strong>{selectedDeduction.zone}</strong>
              </div>
              <div className="wm-callout-row">
                <span>Marks Deducted:</span>
                <strong className="wm-text-red">{selectedDeduction.marksDeducted} marks</strong>
              </div>
              <div className="wm-callout-row">
                <span>Assigned Shift Lead:</span>
                <strong>{selectedDeduction.assignedStaff}</strong>
              </div>
              {selectedDeduction.evidenceNote && (
                <div className="wm-callout-row">
                  <span>Staff Containment Evidence:</span>
                  <p>{selectedDeduction.evidenceNote}</p>
                </div>
              )}
            </div>

            <div className="wm-modal-btn-row">
              <button
                type="button"
                className="wm-btn wm-btn--outline"
                onClick={() => setSelectedDeduction(null)}
              >
                Close
              </button>
              {selectedDeduction.status === 'Restoration Requested' && (
                <button
                  type="button"
                  className="wm-btn wm-btn--primary"
                  onClick={() => handleApproveRestoration(selectedDeduction)}
                >
                  Approve Evidence & Sign Off Restoration
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Notice */}
      {confirmNotice && (
        <WarehouseConfirmModal
          title={confirmNotice.title}
          description={confirmNotice.desc}
          badgeText="Verified"
          onClose={() => setConfirmNotice(null)}
        />
      )}
    </div>
  )
}
