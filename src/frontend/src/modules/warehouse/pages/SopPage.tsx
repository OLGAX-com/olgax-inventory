import { useState } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type ManagerSopDeduction } from '../data/warehouseStore'
import { WarehouseConfirmModal } from '../components/WarehousePopups'
import { downloadWarehouseCsv } from '../utils/warehouseExport'

export function SopPage() {
  const { sopScorecards, sopDeductions, submitSopRestorationSignoff, requestSopFollowUp, isRealMode } = useWarehouse()

  const totalScore = sopScorecards.reduce((sum, c) => sum + Number(c.score || 0), 0)
  const totalMaxScore = sopScorecards.reduce((sum, c) => sum + Number(c.maxScore), 0) || (isRealMode ? 0 : 100)
  const totalDeducted = sopScorecards.reduce((sum, c) => sum + c.deductions, 0)
  const totalRestored = sopScorecards.reduce((sum, c) => sum + c.restored, 0)
  const openWarningsCount = sopDeductions.filter((d) => d.status !== 'Verified & Restored').length

  const restored = sopDeductions.filter(item => item.status === 'Verified & Restored')
  const [activeTab, setActiveTab] = useState<'overview' | 'deductions' | 'improvements' | 'warnings'>('overview')
  const [selectedDeduction, setSelectedDeduction] = useState<ManagerSopDeduction | null>(null)
  const [confirmNotice, setConfirmNotice] = useState<{ title: string; desc: string } | null>(null)

  const handleApproveRestoration = async (ded: ManagerSopDeduction) => {
    if (await submitSopRestorationSignoff(ded.id) === false) return
    setSelectedDeduction(null)
    setConfirmNotice({
      title: 'Restoration Signed Off',
      desc: `Manager sign-off completed for ${ded.criterion}.`,
    })
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <span className="wm-eyebrow wm-eyebrow--teal">WAREHOUSE MANAGER WORKSPACE / SOP</span>
          <h2>Warehouse SOP audits</h2>
          <p>Monitor department compliance and follow up on admin audit findings.</p>
        </div>
        <div className="wm-page-header-actions">
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => {
              downloadWarehouseCsv(
                `warehouse-sop-audit-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Finding ID', 'Criterion', 'Department', 'Zone', 'Points', 'Assigned Staff', 'Status', 'Evidence Note'],
                sopDeductions.map((d) => [d.id, d.criterion, d.department, d.zone, d.marksDeducted, d.assignedStaff, d.status, d.evidenceNote || ''])
              )
              setConfirmNotice({ title: 'SOP Audit Exported', desc: 'Compliance findings exported to CSV.' })
            }}
          >
            Export audit
          </button>
          <button
            type="button"
            className="wm-btn wm-btn--primary wm-btn--sm"
            onClick={() => {
              if (isRealMode) {
                void requestSopFollowUp().then(() =>
                  setConfirmNotice({ title: 'Follow-up Requested', desc: 'Recorded the follow-up in the audit trail.' })
                ).catch(() => { /* Provider shows the error. */ })
                return
              }
              setConfirmNotice({ title: 'Follow-up Requested', desc: 'Submitted restoration review request to Operations Admin.' })
            }}
          >
            Request follow-up
          </button>
        </div>
      </div>

      {/* Light blue context bar */}
      <div className="wm-notice-strip wm-notice-strip--blue" style={{ justifyContent: 'space-between' }}>
        <div>
          <strong className="wm-d-block" style={{ color: 'var(--wm-text)' }}>
            {isRealMode ? 'SOP compliance' : 'SOP-WH-019 · Admin audit · 18 Nov 2026'}
          </strong>
          <small className="wm-td-muted">
            {isRealMode ? `${sopScorecards.length} department scorecards` : 'Central Warehouse · 4 departments · 10 zones · Example rubric: 25 marks per department'}
          </small>
        </div>
        <span style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.04em' }}>
          {isRealMode ? 'LIVE POSTGRESQL AUDIT' : 'EXAMPLE AUDIT DATA'}
        </span>
      </div>

      {isRealMode && !sopScorecards.length && <p className="wm-notice-strip">No department scorecards are available.</p>}
      {/* 4 KPI Cards (Figma 1923:4070) */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Current SOP score</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue">
              <WarehouseIcon name="sop" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{isRealMode ? `${totalScore} / ${totalMaxScore}` : '80 / 100'}</span></div>
          <span className="wm-metric-foot">{isRealMode ? 'Recorded scorecards' : 'Admin-published · Example target 85'}</span>
        </div>
        <div className="wm-metric-card wm-metric-card--red">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Marks deducted</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--red">
              <WarehouseIcon name="alert" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{isRealMode ? `-${totalDeducted}` : '-25'}</span></div>
          <span className="wm-metric-foot">{sopDeductions.length} recorded audit findings</span>
        </div>
        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Marks restored</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green">
              <WarehouseIcon name="check" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{isRealMode ? `+${totalRestored}` : '+5'}</span></div>
          <span className="wm-metric-foot">Verified improvements</span>
        </div>
        <div className="wm-metric-card wm-metric-card--red">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Open warnings</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--red">
              <WarehouseIcon name="bell" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{isRealMode ? String(openWarningsCount).padStart(2, '0') : '03'}</span></div>
          <span className="wm-metric-foot">{isRealMode ? 'Unresolved findings' : '2 critical · 1 warning'}</span>
        </div>
      </div>

      {/* 4 SOP Tabs */}
      <div className="wm-sop-tabs-bar">
        <button
          type="button"
          className={`wm-sop-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          Overview
        </button>
        <button
          type="button"
          className={`wm-sop-tab-btn ${activeTab === 'deductions' ? 'active' : ''}`}
          onClick={() => setActiveTab('deductions')}
        >
          Mark deductions ({sopDeductions.length})
        </button>
        <button
          type="button"
          className={`wm-sop-tab-btn ${activeTab === 'improvements' ? 'active' : ''}`}
          onClick={() => setActiveTab('improvements')}
        >
          Verified improvements ({isRealMode ? restored.length : 2})
        </button>
        <button
          type="button"
          className={`wm-sop-tab-btn ${activeTab === 'warnings' ? 'active' : ''}`}
          onClick={() => setActiveTab('warnings')}
        >
          Warnings ({isRealMode ? openWarningsCount : 3})
        </button>
      </div>

      {activeTab === 'overview' && (
        <>
          <div>
            <div className="wm-card-head" style={{ marginBottom: '12px', alignItems: 'center' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 700 }}>Department SOP scores</h3>
              <span className="wm-td-muted">{sopScorecards.length} departments</span>
            </div>

            <div className="wm-sop-scorecards-grid">
              {sopScorecards.map((card) => (
                <div key={card.department} className="wm-sop-scorecard">
                  <div className="wm-card-head">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '18px' }}>{card.symbol}</span>
                      <strong style={{ fontSize: '14px' }}>{card.department}</strong>
                    </div>
                    <span className="wm-td-muted">{card.status}</span>
                  </div>
                  <div className="wm-text-primary" style={{ fontSize: '22px', fontWeight: 700 }}>
                    {card.score} / {card.maxScore}
                  </div>
                  <p className="wm-td-muted">{card.zones}</p>
                  <p className="wm-td-muted">
                    {card.maxScore} base − {card.deductions} deductions + {card.restored} restored
                  </p>
                  <p style={{ fontSize: '11.5px', color: 'var(--wm-text-secondary)' }}>
                    Focus: {card.keyFocus}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <section className="wm-card">
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Priority audit findings ({sopDeductions.length})</h3>
              <p>Critical findings need containment now. Warnings are linked to existing deductions, not extra penalties.</p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {sopDeductions.map((ded) => (
                <div key={ded.id} className="wm-sop-finding-row">
                  <div>
                    <strong>{ded.criterion}</strong>
                    <small className="wm-d-block wm-td-muted">{ded.id} · {ded.assignedStaff}</small>
                  </div>
                  <div>
                    <strong>{ded.department}</strong>
                    <small className="wm-d-block wm-td-muted">{ded.zone}</small>
                  </div>
                  <strong className="wm-text-red">{ded.marksDeducted}</strong>
                  <span
                    className={`wm-status-pill ${
                      ded.status === 'Verified & Restored'
                        ? 'wm-status-pill--approved'
                        : ded.status === 'Restoration Requested'
                        ? 'wm-status-pill--blue'
                        : 'wm-status-pill--error'
                    }`}
                  >
                    {ded.status === 'Verified & Restored' ? 'Restored' : ded.status === 'Restoration Requested' ? 'Pending Sign-off' : 'Critical'}
                  </span>
                  <button
                    type="button"
                    className="wm-link-btn"
                    style={{ textAlign: 'right' }}
                    onClick={() => setSelectedDeduction(ded)}
                  >
                    Review finding →
                  </button>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {activeTab === 'deductions' && (
        <section className="wm-card">
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Audit Deduction Ledger</h3>
          <div className="wm-table-wrap">
            <table className="wm-table">
              <thead>
                <tr>
                  <th>Finding ID</th>
                  <th>Criterion</th>
                  <th>Department</th>
                  <th>Zone</th>
                  <th>Marks</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {sopDeductions.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{d.id}</strong></td>
                    <td>{d.criterion}</td>
                    <td>{d.department}</td>
                    <td className="wm-td-muted">{d.zone}</td>
                    <td><strong className="wm-text-red">{d.marksDeducted}</strong></td>
                    <td><span className="wm-status-pill wm-status-pill--pending">{d.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {isRealMode && (activeTab === 'improvements' || activeTab === 'warnings') && (
        <section className="wm-card">
          <h3>{activeTab === 'improvements' ? 'Verified improvements' : 'Open findings'}</h3>
          {sopDeductions.filter(item => (item.status === 'Verified & Restored') === (activeTab === 'improvements')).map(item =>
            <div className="wm-callout-row" key={item.id}>
              <span>{item.zone} · {item.criterion}</span>
              <button type="button" className="wm-btn wm-btn--outline" onClick={() => setSelectedDeduction(item)}>{item.status}</button>
            </div>
          )}
          {(activeTab === 'improvements' ? restored.length : openWarningsCount) === 0 && <p>No matching findings.</p>}
        </section>
      )}
      {!isRealMode && activeTab === 'improvements' && (
        <section className="wm-card">
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Verified Improvements (+5 pts)</h3>
          <p>Improvements verified by Operations Admin after containment evidence was reviewed.</p>
          <div className="wm-callout-box">
            <div className="wm-callout-row"><span>Zone D · Chiller Seal Replacement</span><strong className="wm-text-green">+3 pts restored</strong></div>
            <div className="wm-callout-row"><span>Zone C · Pallet Spacing & Pest Trap Audit</span><strong className="wm-text-green">+2 pts restored</strong></div>
          </div>
        </section>
      )}

      {!isRealMode && activeTab === 'warnings' && (
        <section className="wm-card">
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Open Compliance Warnings ({isRealMode ? openWarningsCount : 3})</h3>
          <div className="wm-callout-box">
            <div className="wm-callout-row"><span>Expired produce in bulk bin (Zone A)</span><strong className="wm-text-red">Critical</strong></div>
            <div className="wm-callout-row"><span>Raw seafood leakage risk (Zone B)</span><strong className="wm-text-red">Critical</strong></div>
            <div className="wm-callout-row"><span>Handwashing check not recorded (Zone F)</span><strong className="wm-text-amber">Warning</strong></div>
          </div>
        </section>
      )}

      {!isRealMode && <div className="wm-two-col">
        <div className="wm-card">
          <h4 style={{ fontSize: '14px', fontWeight: 700 }}>How the score is calculated</h4>
          <p className="wm-td-muted" style={{ lineHeight: 1.7 }}>
            100 base marks<br />
            −25 admin-recorded deductions<br />
            +5 admin-verified restoration<br />
            <strong>= 80 / 100 current warehouse score</strong>
          </p>
        </div>
        <div className="wm-card">
          <h4 style={{ fontSize: '14px', fontWeight: 700 }}>Next audit follow-up</h4>
          <p className="wm-td-muted" style={{ lineHeight: 1.7 }}>
            Last audit: Admin · 18 Nov 2026<br />
            Follow-up due: 20 Nov 2026<br />
            Pending evidence: Freezer inspection log<br />
            Score authority: Admin only
          </p>
        </div>
      </div>}

      {selectedDeduction && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setSelectedDeduction(null)}
        >
          <div className="wm-modal-card">
            <button type="button" className="wm-modal-close" onClick={() => setSelectedDeduction(null)}>×</button>
            <h2>{selectedDeduction.criterion}</h2>
            <p className="wm-modal-sub">{selectedDeduction.id} · {selectedDeduction.department} ({selectedDeduction.zone})</p>
            <div className="wm-callout-box">
              <div className="wm-callout-row"><span>Assigned Staff</span><strong>{selectedDeduction.assignedStaff}</strong></div>
              <div className="wm-callout-row"><span>Marks Deducted</span><strong className="wm-text-red">{selectedDeduction.marksDeducted}</strong></div>
              <div className="wm-callout-row"><span>Status</span><strong>{selectedDeduction.status}</strong></div>
            </div>
            <div className="wm-modal-btn-row">
              <button type="button" className="wm-btn wm-btn--outline" onClick={() => setSelectedDeduction(null)}>Close</button>
              {selectedDeduction.status !== 'Verified & Restored' && (!isRealMode ||
                (selectedDeduction.status === 'Restoration Requested' && selectedDeduction.evidenceNote)) && (
                <button type="button" className="wm-btn wm-btn--primary" onClick={() => handleApproveRestoration(selectedDeduction)}>
                  Sign Off Containment
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {confirmNotice && (
        <WarehouseConfirmModal
          title={confirmNotice.title}
          description={confirmNotice.desc}
          badgeText="SOP Updated"
          backLabel="Done"
          onClose={() => setConfirmNotice(null)}
        />
      )}
    </div>
  )
}
