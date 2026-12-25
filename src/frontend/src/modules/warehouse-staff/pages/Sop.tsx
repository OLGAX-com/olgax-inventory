import { useState } from 'react'
import { EvidenceModal } from '../components/sop/EvidenceModal'
import { EvidenceRecordModal } from '../components/sop/EvidenceRecordModal'
import { SopChecklistModal } from '../components/sop/SopChecklistModal'
import { SopDeductions } from '../components/sop/SopDeductions'
import { SopImprovements } from '../components/sop/SopImprovements'
import { SopOverview } from '../components/sop/SopOverview'
import { SopWarnings } from '../components/sop/SopWarnings'
import type { FindingActions } from '../components/sop/findingActions'
import { needsEvidence, summariseFindings } from '../components/sop/findingRules'
import { WarehouseConfirmModal } from '../components/WarehouseStaffPopups'
import { useWarehouseStaff } from '../data/warehouseStaffStore'
import type { WarehouseSopFinding } from '../types/warehouseStaffTypes'

type SopTab = 'overview' | 'deductions' | 'improvements' | 'warnings'

export function Sop() {
  const { sopScorecards, sopFindings, isRealMode, profile, zones } = useWarehouseStaff()
  const [activeTab, setActiveTab] = useState<SopTab>('overview')
  const [evidenceFinding, setEvidenceFinding] = useState<WarehouseSopFinding | null>(null)
  const [recordFinding, setRecordFinding] = useState<WarehouseSopFinding | null>(null)
  const [checklistOpen, setChecklistOpen] = useState(false)
  const [submittedTitle, setSubmittedTitle] = useState('')

  const summary = summariseFindings(sopFindings)
  const nextFinding = sopFindings.find(needsEvidence) ?? (isRealMode ? undefined : sopFindings[0])
  // The Demo counts match the fixed example cards shown in these tabs.
  const tabs: [SopTab, string][] = [
    ['overview', 'Overview'],
    ['deductions', `Mark deductions (${isRealMode ? sopFindings.length : 7})`],
    ['improvements', `Verified improvements (${isRealMode ? summary.verified.length : 2})`],
    ['warnings', `Warnings (${isRealMode ? summary.warnings.length : 3})`],
  ]
  const actions: FindingActions = {
    onSubmitEvidence: setEvidenceFinding,
    onViewRecord: setRecordFinding,
  }

  return (
    <div className="ws-page ws-fade-in">
      <div className="ws-sop-heading">
        <span className="ws-tag-sub">WAREHOUSE STAFF WORKSPACE / SOP</span>
        <div className="ws-sop-title-row">
          <div>
            <h1 className="ws-sop-page-title">My SOP workspace</h1>
            <p className="ws-sop-page-desc">
              See department scores, your corrective tasks and admin audit feedback.
            </p>
          </div>
          <div className="ws-sop-actions-row">
            <button
              type="button"
              className="ws-btn ws-btn--outline"
              onClick={() => setChecklistOpen(true)}
            >
              View checklist
            </button>
            <button
              type="button"
              className="ws-btn ws-btn--primary"
              disabled={isRealMode && !nextFinding}
              onClick={() => nextFinding && setEvidenceFinding(nextFinding)}
            >
              Submit evidence
            </button>
          </div>
        </div>
      </div>

      <div className="ws-sop-context-card">
        <div className="ws-sop-context-head">
          <strong>
            {isRealMode
              ? profile.facility || 'Warehouse'
              : 'SOP-WH-019 · Admin audit · 18 Nov 2026'}
          </strong>
          <span className="ws-sop-context-tag">
            {isRealMode ? 'WAREHOUSE RECORDS' : 'EXAMPLE AUDIT DATA'}
          </span>
        </div>
        <p>
          {isRealMode
            ? sopScorecards.length + ' departments · ' + zones.length + ' zones'
            : 'Central Warehouse · 4 departments · 10 zones · Example rubric: 25 marks per department'}
        </p>
      </div>

      <div className="ws-sop-metrics-grid">
        <div className="ws-sop-metric-card">
          <span className="ws-sop-metric-label">
            {isRealMode ? 'Department scorecards' : 'Warehouse SOP score'}
          </span>
          <strong className="ws-sop-metric-val ws-sop-metric-val--primary">
            {isRealMode ? sopScorecards.length : '80 / 100'}
          </strong>
          <span className="ws-sop-metric-sub">Read only</span>
        </div>
        <div className="ws-sop-metric-card">
          <span className="ws-sop-metric-label">My open actions</span>
          <strong className="ws-sop-metric-val">
            {String(summary.openActions.length).padStart(2, '0')}
          </strong>
          <span className="ws-sop-metric-sub">Assigned to your warehouse shift</span>
        </div>
        <div className="ws-sop-metric-card">
          <span className="ws-sop-metric-label">Awaiting admin review</span>
          <strong className="ws-sop-metric-val ws-sop-metric-val--primary">
            {String(summary.awaitingReview.length).padStart(2, '0')}
          </strong>
          <span className="ws-sop-metric-sub">Evidence submitted; score unchanged</span>
        </div>
        <div className="ws-sop-metric-card">
          <span className="ws-sop-metric-label">Open warnings</span>
          <strong className="ws-sop-metric-val ws-sop-metric-val--error">
            {String(summary.warnings.length).padStart(2, '0')}
          </strong>
          <span className="ws-sop-metric-sub">
            {isRealMode ? 'Critical findings and warnings' : '2 critical · 1 warning'}
          </span>
        </div>
      </div>

      <div className="ws-sop-tabs" role="tablist">
        {tabs.map(([tab, label]) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            className={`ws-sop-tab ${activeTab === tab ? 'active' : ''}`}
            onClick={() => setActiveTab(tab)}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && <SopOverview {...actions} />}
      {activeTab === 'deductions' && <SopDeductions {...actions} />}
      {activeTab === 'improvements' && <SopImprovements {...actions} />}
      {activeTab === 'warnings' && <SopWarnings {...actions} />}

      {evidenceFinding && (
        <EvidenceModal
          finding={evidenceFinding}
          onClose={() => setEvidenceFinding(null)}
          onSubmitted={() => {
            setSubmittedTitle(evidenceFinding.title)
            setEvidenceFinding(null)
          }}
        />
      )}
      {recordFinding && (
        <EvidenceRecordModal finding={recordFinding} onClose={() => setRecordFinding(null)} />
      )}
      {checklistOpen && <SopChecklistModal onClose={() => setChecklistOpen(false)} />}
      {submittedTitle && (
        <WarehouseConfirmModal
          title="SOP Evidence Submitted"
          description={`Evidence for "${submittedTitle}" submitted for warehouse manager review and admin sign-off.`}
          badgeText={isRealMode ? 'Awaiting review' : 'Awaiting Admin Verification'}
          backLabel="Back to SOP"
          onClose={() => setSubmittedTitle('')}
        />
      )}
    </div>
  )
}
