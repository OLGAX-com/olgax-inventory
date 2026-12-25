import { useState, useMemo } from 'react'
import {
  useWarehouseStaff,
  type WarehouseSopFinding,
  type WarehouseStaffPage,
} from '../data/warehouseStaffStore'
import { WarehouseStaffPanel } from '../components/WarehouseStaffChrome'
import { WarehouseConfirmModal } from '../components/WarehouseStaffPopups'

export function Sop({ onNavigate }: { onNavigate?: (p: WarehouseStaffPage) => void }) {
  void onNavigate
  const {
    sopScorecards,
    sopFindings,
    sopChecklist,
    submitSopEvidence,
    acknowledgeSopFinding,
    toggleSopChecklist,
    isRealMode,
    profile,
    zones,
  } = useWarehouseStaff()
  const verified = sopFindings.filter((f) => f.status === 'Verified correction')
  const warnings = sopFindings.filter((f) => f.status === 'Warning' || f.status === 'Critical')
  const pending = sopFindings.filter((f) => f.status === 'Awaiting admin review')
  const actionable = sopFindings.find((f) => ['Assigned', 'Critical', 'Warning'].includes(f.status))

  const [activeTab, setActiveTab] = useState<
    'overview' | 'deductions' | 'improvements' | 'warnings'
  >('overview')
  const [searchQuery, setSearchQuery] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')

  // Modals
  const [selectedFindingForEvidence, setSelectedFindingForEvidence] =
    useState<WarehouseSopFinding | null>(null)
  const [selectedFindingForReview, setSelectedFindingForReview] =
    useState<WarehouseSopFinding | null>(null)
  const [checklistOpen, setChecklistOpen] = useState(false)
  const [evidenceText, setEvidenceText] = useState('')
  const [evidencePhotoAttached, setEvidencePhotoAttached] = useState(true)
  const [successModal, setSuccessModal] = useState<{
    title: string
    detail: string
    badge: string
  } | null>(null)

  // Metrics
  const openActionsCount = useMemo(
    () => sopFindings.filter((f) => f.status === 'Assigned' || f.status === 'Critical').length,
    [sopFindings],
  )
  const awaitingReviewCount = pending.length
  const warningsCount = warnings.length

  // Filtered deductions
  const filteredFindings = useMemo(() => {
    return sopFindings.filter((f) => {
      const matchSearch =
        searchQuery === '' ||
        f.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        f.reference.toLowerCase().includes(searchQuery.toLowerCase()) ||
        f.zone.toLowerCase().includes(searchQuery.toLowerCase())
      const matchDept = departmentFilter === 'All' || f.department === departmentFilter
      const matchStatus =
        statusFilter === 'All' ||
        (statusFilter === 'Assigned' && f.status === 'Assigned') ||
        (statusFilter === 'Critical' && f.status === 'Critical') ||
        (statusFilter === 'Warning' && f.status === 'Warning') ||
        (statusFilter === 'Awaiting review' && f.status === 'Awaiting admin review') ||
        (statusFilter === 'Verified correction' && f.status === 'Verified correction')
      return matchSearch && matchDept && matchStatus
    })
  }, [sopFindings, searchQuery, departmentFilter, statusFilter])

  const handleOpenEvidence = (finding: WarehouseSopFinding) => {
    setSelectedFindingForEvidence(finding)
    setEvidenceText(
      isRealMode
        ? ''
        : finding.evidenceNote ||
            'Rectified on ' + finding.zone + '. Proper containment carried out.',
    )
    setEvidencePhotoAttached(true)
  }

  const handleSubmitEvidence = async () => {
    if (!selectedFindingForEvidence || !evidenceText.trim()) return
    if ((await submitSopEvidence(selectedFindingForEvidence.id, evidenceText.trim())) === false)
      return
    const findingName = selectedFindingForEvidence.title
    setSelectedFindingForEvidence(null)
    setSuccessModal({
      title: 'SOP Evidence Submitted',
      detail: `Evidence for "${findingName}" submitted for warehouse manager review and admin sign-off.`,
      badge: isRealMode ? 'Awaiting review' : 'Awaiting Admin Verification',
    })
  }

  return (
    <div className="ws-page ws-fade-in">
      {/* Page Heading */}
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
              disabled={!actionable && isRealMode}
              onClick={() => {
                const finding = actionable ?? sopFindings[0]
                if (finding) handleOpenEvidence(finding)
              }}
            >
              Submit evidence
            </button>
          </div>
        </div>
      </div>

      {/* 3. Audit Context Card */}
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

      {/* 4. Metric Cards */}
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
          <strong className="ws-sop-metric-val">{String(openActionsCount).padStart(2, '0')}</strong>
          <span className="ws-sop-metric-sub">Assigned to your warehouse shift</span>
        </div>
        <div className="ws-sop-metric-card">
          <span className="ws-sop-metric-label">Awaiting admin review</span>
          <strong className="ws-sop-metric-val ws-sop-metric-val--primary">
            {String(awaitingReviewCount).padStart(2, '0')}
          </strong>
          <span className="ws-sop-metric-sub">Evidence submitted; score unchanged</span>
        </div>
        <div className="ws-sop-metric-card">
          <span className="ws-sop-metric-label">Open warnings</span>
          <strong className="ws-sop-metric-val ws-sop-metric-val--error">
            {String(warningsCount).padStart(2, '0')}
          </strong>
          <span className="ws-sop-metric-sub">
            {isRealMode ? 'Critical findings and warnings' : '2 critical · 1 warning'}
          </span>
        </div>
      </div>

      {/* 5. SOP Navigation Tabs */}
      <div className="ws-sop-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'overview'}
          className={`ws-sop-tab ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          Overview
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'deductions'}
          className={`ws-sop-tab ${activeTab === 'deductions' ? 'active' : ''}`}
          onClick={() => setActiveTab('deductions')}
        >
          Mark deductions ({isRealMode ? sopFindings.length : 7})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'improvements'}
          className={`ws-sop-tab ${activeTab === 'improvements' ? 'active' : ''}`}
          onClick={() => setActiveTab('improvements')}
        >
          Verified improvements ({isRealMode ? verified.length : 2})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'warnings'}
          className={`ws-sop-tab ${activeTab === 'warnings' ? 'active' : ''}`}
          onClick={() => setActiveTab('warnings')}
        >
          Warnings ({isRealMode ? warnings.length : 3})
        </button>
      </div>

      {/* 6. TAB CONTENTS */}
      {activeTab === 'overview' && (
        <div className="ws-sop-overview-content ws-fade-in">
          {/* Department scorecards */}
          <div className="ws-sop-section-header">
            <h3>Warehouse department scores · read-only</h3>
            <span>{isRealMode ? 'Recorded scores' : '4 departments · 10 zones'}</span>
          </div>

          <div className="ws-sop-scorecards-grid">
            {!sopScorecards.length && <p>No published department scores.</p>}
            {sopScorecards.map((card) => (
              <div key={card.department} className="ws-sop-scorecard">
                <div className="ws-sop-scorecard-top">
                  <div className="ws-sop-scorecard-title-group">
                    <span className="ws-sop-scorecard-icon">{card.symbol}</span>
                    <div>
                      <h4>{card.department}</h4>
                      <p>{card.focus}</p>
                    </div>
                  </div>
                  <span
                    className={`ws-sop-scorecard-badge ${
                      card.status.includes('Critical')
                        ? 'ws-sop-scorecard-badge--error'
                        : card.status.includes('Improving')
                          ? 'ws-sop-scorecard-badge--success'
                          : 'ws-sop-scorecard-badge--warning'
                    }`}
                  >
                    {card.status}
                  </span>
                </div>

                <div className="ws-sop-scorecard-score-box">
                  <div className="ws-sop-scorecard-score">
                    {card.score}
                    {card.maxScore && ' / ' + card.maxScore}
                  </div>
                  {isRealMode && (
                    <small>
                      {card.deductions} deducted · {card.restored} restored
                    </small>
                  )}
                  <div className="ws-sop-scorecard-movement">{card.movement}</div>
                </div>

                <div className="ws-sop-scorecard-zones">
                  {card.zones.split('\n').map((z, idx) => (
                    <span key={idx} className="ws-sop-zone-tag">
                      {z}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Priority action register */}
          <WarehouseStaffPanel
            title={'My assigned corrective actions (' + (isRealMode ? sopFindings.length : 5) + ')'}
            description={
              isRealMode
                ? profile.displayName + ' · Evidence requires review.'
                : 'Kapila Gamage · Shift actions. Evidence submission does not restore marks until admin verification.'
            }
          >
            <div className="ws-sop-table-wrap">
              <div className="ws-sop-table-header">
                <span className="ws-sop-col-main">FINDING / REFERENCE</span>
                <span className="ws-sop-col-dept">DEPARTMENT / ZONE</span>
                <span className="ws-sop-col-marks">MARKS</span>
                <span className="ws-sop-col-status">STATUS</span>
                <span className="ws-sop-col-action">NEXT ACTION</span>
              </div>

              <div className="ws-sop-rows-list">
                {!sopFindings.length && <p>No findings assigned.</p>}
                {(isRealMode ? sopFindings : sopFindings.slice(0, 5)).map((finding) => (
                  <div key={finding.id} className="ws-sop-finding-row">
                    <div className="ws-sop-col-main">
                      <strong>{finding.title}</strong>
                      <small>{finding.reference}</small>
                    </div>
                    <div className="ws-sop-col-dept">
                      <strong>{finding.department}</strong>
                      <small>{finding.zone}</small>
                    </div>
                    <div className="ws-sop-col-marks">
                      <span className="ws-sop-points">{finding.points}</span>
                    </div>
                    <div className="ws-sop-col-status">
                      <span
                        className={`ws-sop-status-pill ${
                          finding.status === 'Critical'
                            ? 'ws-sop-status-pill--critical'
                            : finding.status === 'Awaiting admin review'
                              ? 'ws-sop-status-pill--review'
                              : finding.status === 'Warning'
                                ? 'ws-sop-status-pill--warning'
                                : 'ws-sop-status-pill--assigned'
                        }`}
                      >
                        {finding.status}
                      </span>
                    </div>
                    <div className="ws-sop-col-action">
                      {finding.status === 'Verified correction' ? (
                        <button
                          type="button"
                          className="ws-sop-action-link ws-sop-action-link--blue"
                          onClick={() => setSelectedFindingForReview(finding)}
                        >
                          View verification →
                        </button>
                      ) : finding.status === 'Awaiting admin review' ? (
                        <button
                          type="button"
                          className="ws-sop-action-link ws-sop-action-link--blue"
                          onClick={() => setSelectedFindingForReview(finding)}
                        >
                          View submission →
                        </button>
                      ) : (
                        <div
                          style={{
                            display: 'flex',
                            gap: '8px',
                            alignItems: 'center',
                            justifyContent: 'flex-end',
                            flexWrap: 'wrap',
                          }}
                        >
                          {(finding.status === 'Critical' || finding.status === 'Warning') && (
                            <button
                              type="button"
                              className="ws-sop-action-link ws-sop-action-link--blue"
                              onClick={() => acknowledgeSopFinding(finding.id)}
                            >
                              Acknowledge
                            </button>
                          )}
                          <button
                            type="button"
                            className="ws-sop-action-link"
                            onClick={() => handleOpenEvidence(finding)}
                          >
                            {finding.actionLabel || 'Fix & submit →'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </WarehouseStaffPanel>

          {/* Follow-up info cards */}
          <div className="ws-sop-followup-grid">
            <div className="ws-sop-followup-card">
              <h4>Your next steps</h4>
              <ol>
                <li>Acknowledge the assigned finding.</li>
                <li>Contain unsafe or expired stock immediately.</li>
                <li>
                  {isRealMode
                    ? 'Describe the corrective action in your evidence note.'
                    : 'Correct the issue and attach clear evidence photos.'}
                </li>
                <li>Submit for manager follow-up and admin verification.</li>
              </ol>
            </div>
            <div className="ws-sop-followup-card">
              <h4>Your pending review</h4>
              {isRealMode ? (
                pending.length ? (
                  pending.map((f) => (
                    <p key={f.id}>
                      {f.title} · {f.evidenceSubmittedAt}
                    </p>
                  ))
                ) : (
                  <p>No pending reviews.</p>
                )
              ) : (
                <>
                  <p>
                    <strong>Freezer-log correction · Zone E</strong>
                  </p>
                  <p>Evidence submitted: 18 Nov, 16:40</p>
                  <p>
                    Status: <span className="ws-sop-status-tag">Awaiting admin verification</span>
                  </p>
                  <small>Score impact: No restoration until admin audits</small>
                </>
              )}
            </div>
          </div>

          {/* Authority warning */}
          <div className="ws-sop-authority-box">
            <strong>
              {isRealMode ? 'Score changes require review' : 'Score changes are admin-controlled'}
            </strong>
            <p>
              You can acknowledge a finding, carry out a correction and submit evidence. Staff
              cannot modify scores.
            </p>
            {!isRealMode && (
              <small>
                Example score: 100 base − 25 deducted + 5 verified restoration = 80 / 100. Warnings
                do not create a second deduction.
              </small>
            )}
          </div>
        </div>
      )}

      {activeTab === 'deductions' && (
        <div className="ws-sop-deductions-content ws-fade-in">
          <WarehouseStaffPanel
            title="Audit deduction ledger"
            description="Deductions stay in the audit history even after correction. Verified restoration is recorded separately."
          >
            {/* Filter bar */}
            <div className="ws-sop-filter-bar">
              <div className="ws-sop-search-input-wrap">
                <span className="ws-sop-search-icon">⌕</span>
                <input
                  type="text"
                  placeholder="Search finding, zone or criterion…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="ws-sop-search-input"
                />
              </div>

              <select
                className="ws-sop-select"
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                aria-label="Filter by department"
              >
                <option value="All">All departments ▾</option>
                {isRealMode ? (
                  [...new Set(sopFindings.map((f) => f.department))].map((dept) => (
                    <option key={dept}>{dept}</option>
                  ))
                ) : (
                  <>
                    <option value="Vegetable & Fresh Foods">Vegetable & Fresh Foods</option>
                    <option value="Dry department">Dry department</option>
                    <option value="Meat & Seafood">Meat & Seafood</option>
                    <option value="Hot Kitchen">Hot Kitchen</option>
                  </>
                )}
              </select>

              <select
                className="ws-sop-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
              >
                <option value="All">All statuses ▾</option>
                <option value="Critical">Critical</option>
                <option value="Assigned">Assigned</option>
                <option value="Warning">Warning</option>
                <option value="Awaiting review">Awaiting review</option>
                <option value="Verified correction">Verified correction</option>
              </select>
            </div>

            {/* Table */}
            <div className="ws-sop-table-wrap">
              <div className="ws-sop-table-header">
                <span className="ws-sop-col-main">FINDING / CRITERION</span>
                <span className="ws-sop-col-dept">DEPARTMENT / ZONE</span>
                <span className="ws-sop-col-marks">MARKS</span>
                <span className="ws-sop-col-status">STATUS</span>
                <span className="ws-sop-col-action">NEXT ACTION</span>
              </div>

              <div className="ws-sop-rows-list">
                {!filteredFindings.length && <p>No matching findings.</p>}
                {filteredFindings.map((finding) => (
                  <div key={finding.id} className="ws-sop-finding-row">
                    <div className="ws-sop-col-main">
                      <strong>{finding.title}</strong>
                      <small>{finding.reference}</small>
                    </div>
                    <div className="ws-sop-col-dept">
                      <strong>{finding.department}</strong>
                      <small>{finding.zone}</small>
                    </div>
                    <div className="ws-sop-col-marks">
                      <span className="ws-sop-points">{finding.points}</span>
                    </div>
                    <div className="ws-sop-col-status">
                      <span
                        className={`ws-sop-status-pill ${
                          finding.status === 'Critical'
                            ? 'ws-sop-status-pill--critical'
                            : finding.status === 'Verified correction'
                              ? 'ws-sop-status-pill--verified'
                              : finding.status === 'Awaiting admin review'
                                ? 'ws-sop-status-pill--review'
                                : finding.status === 'Warning'
                                  ? 'ws-sop-status-pill--warning'
                                  : 'ws-sop-status-pill--assigned'
                        }`}
                      >
                        {finding.status}
                      </span>
                    </div>
                    <div className="ws-sop-col-action">
                      {finding.status === 'Verified correction' ? (
                        <button
                          type="button"
                          className="ws-sop-action-link ws-sop-action-link--blue"
                          onClick={() => setSelectedFindingForReview(finding)}
                        >
                          View verification →
                        </button>
                      ) : finding.status === 'Awaiting admin review' ? (
                        <button
                          type="button"
                          className="ws-sop-action-link ws-sop-action-link--blue"
                          onClick={() => setSelectedFindingForReview(finding)}
                        >
                          View submission →
                        </button>
                      ) : (
                        <div
                          style={{
                            display: 'flex',
                            gap: '8px',
                            alignItems: 'center',
                            justifyContent: 'flex-end',
                            flexWrap: 'wrap',
                          }}
                        >
                          {(finding.status === 'Critical' || finding.status === 'Warning') && (
                            <button
                              type="button"
                              className="ws-sop-action-link ws-sop-action-link--blue"
                              onClick={() => acknowledgeSopFinding(finding.id)}
                            >
                              Acknowledge
                            </button>
                          )}
                          <button
                            type="button"
                            className="ws-sop-action-link"
                            onClick={() => handleOpenEvidence(finding)}
                          >
                            {finding.actionLabel || 'Fix & submit →'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </WarehouseStaffPanel>
        </div>
      )}

      {activeTab === 'improvements' && (
        <div className="ws-sop-improvements-content ws-fade-in">
          <WarehouseStaffPanel
            title={
              isRealMode
                ? 'Verified corrections'
                : 'Verified restorations & recovered marks (+5 pts)'
            }
            description="Marks restored after corrective evidence was audited and verified by central operations."
          >
            <div className="ws-sop-improvements-list">
              {isRealMode ? (
                verified.length ? (
                  verified.map((f) => (
                    <div key={f.id} className="ws-sop-improvement-card">
                      <h4>{f.title}</h4>
                      <p>
                        {f.department} · {f.zone}
                      </p>
                      <p>{f.evidenceNote}</p>
                      <button
                        className="ws-btn ws-btn--outline"
                        onClick={() => setSelectedFindingForReview(f)}
                      >
                        View verification
                      </button>
                    </div>
                  ))
                ) : (
                  <p>No verified corrections.</p>
                )
              ) : (
                <>
                  <div className="ws-sop-improvement-card">
                    <div className="ws-sop-improvement-top">
                      <div>
                        <span className="ws-sop-points ws-sop-points--plus">+4 marks restored</span>
                        <h4>Bulk produce bins not clean (SOP-01)</h4>
                        <p>Department: Vegetable & Fresh Foods · Zone A</p>
                      </div>
                      <span className="ws-sop-status-pill ws-sop-status-pill--verified">
                        Verified by Admin
                      </span>
                    </div>
                    <div className="ws-sop-improvement-body">
                      <p>
                        <strong>Corrective Action:</strong> All produce crates were pressure-washed
                        with food-grade disinfectant, completely dried, and re-lined.
                      </p>
                      <small>Verified on 17 Nov, 11:20 by Central Auditor K. Perera</small>
                    </div>
                  </div>

                  <div className="ws-sop-improvement-card">
                    <div className="ws-sop-improvement-top">
                      <div>
                        <span className="ws-sop-points ws-sop-points--plus">+2 marks restored</span>
                        <h4>Date labels missing on stock (SOP-03)</h4>
                        <p>Department: Dry department · Zone C</p>
                      </div>
                      <span className="ws-sop-status-pill ws-sop-status-pill--verified">
                        Verified by Admin
                      </span>
                    </div>
                    <div className="ws-sop-improvement-body">
                      <p>
                        <strong>Corrective Action:</strong> 40 cartons verified with printed thermal
                        date tags with batch numbers clearly visible.
                      </p>
                      <small>Verified on 17 Nov, 14:15 by Central Auditor K. Perera</small>
                    </div>
                  </div>
                </>
              )}
            </div>
          </WarehouseStaffPanel>
        </div>
      )}

      {activeTab === 'warnings' && (
        <div className="ws-sop-warnings-content ws-fade-in">
          <WarehouseStaffPanel
            title={'Active SOP audit warnings (' + (isRealMode ? warnings.length : 3) + ')'}
            description="Review warnings and record the corrective action taken."
          >
            <div className="ws-sop-warnings-list">
              {isRealMode ? (
                warnings.length ? (
                  warnings.map((f) => (
                    <div key={f.id} className="ws-sop-warning-card">
                      <strong>
                        {f.status} · {f.title}
                      </strong>
                      <p>
                        {f.department} · {f.zone}
                      </p>
                      <p>{f.containmentAction}</p>
                      <button
                        className="ws-btn ws-btn--outline"
                        onClick={() => void acknowledgeSopFinding(f.id)}
                      >
                        Acknowledge
                      </button>
                      <button
                        className="ws-btn ws-btn--primary"
                        onClick={() => handleOpenEvidence(f)}
                      >
                        Submit evidence
                      </button>
                    </div>
                  ))
                ) : (
                  <p>No active warnings.</p>
                )
              ) : (
                <>
                  <div className="ws-sop-warning-card ws-sop-warning-card--critical">
                    <div className="ws-sop-warning-head">
                      <span className="ws-sop-warning-badge ws-sop-warning-badge--critical">
                        Critical Warning
                      </span>
                      <strong>SOP-02 · Expired produce in bulk bin</strong>
                    </div>
                    <p>
                      Found expired batch in Bin A-04. Immediate quarantine required within 2 hours
                      of audit notice.
                    </p>
                    <div className="ws-sop-warning-foot">
                      <span>Department: Vegetable & Fresh Foods (Zone A)</span>
                      <button
                        type="button"
                        className="ws-btn ws-btn--primary ws-btn--sm"
                        onClick={() => {
                          const f = sopFindings.find((item) => item.reference.includes('SOP-02'))
                          if (f) handleOpenEvidence(f)
                        }}
                      >
                        Resolve Warning →
                      </button>
                    </div>
                  </div>

                  <div className="ws-sop-warning-card ws-sop-warning-card--critical">
                    <div className="ws-sop-warning-head">
                      <span className="ws-sop-warning-badge ws-sop-warning-badge--critical">
                        Critical Warning
                      </span>
                      <strong>SOP-05 · Raw seafood leakage risk</strong>
                    </div>
                    <p>
                      Drip tray in Zone B Meat chiller missing overflow lining. Risk of
                      cross-contamination.
                    </p>
                    <div className="ws-sop-warning-foot">
                      <span>Department: Meat & Seafood (Zone B)</span>
                      <button
                        type="button"
                        className="ws-btn ws-btn--primary ws-btn--sm"
                        onClick={() => {
                          const f = sopFindings.find((item) => item.reference.includes('SOP-05'))
                          if (f) handleOpenEvidence(f)
                        }}
                      >
                        Resolve Warning →
                      </button>
                    </div>
                  </div>

                  <div className="ws-sop-warning-card">
                    <div className="ws-sop-warning-head">
                      <span className="ws-sop-warning-badge">Hygiene Warning</span>
                      <strong>SOP-07 · Handwashing check not recorded</strong>
                    </div>
                    <p>
                      Shift log missing morning entry for hot kitchen staff entrance. Supervisor
                      sign-off mandatory.
                    </p>
                    <div className="ws-sop-warning-foot">
                      <span>Department: Hot Kitchen (Zone F)</span>
                      <button
                        type="button"
                        className="ws-btn ws-btn--outline ws-btn--sm"
                        onClick={() => {
                          const f = sopFindings.find((item) => item.reference.includes('SOP-07'))
                          if (f) handleOpenEvidence(f)
                        }}
                      >
                        Sign Shift Log →
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </WarehouseStaffPanel>
        </div>
      )}

      {/* POPUP 1: Submit Evidence Modal */}
      {selectedFindingForEvidence && (
        <div
          className="ws-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setSelectedFindingForEvidence(null)}
        >
          <div className="ws-modal-card ws-sop-evidence-modal" role="dialog" aria-modal="true">
            <button
              type="button"
              className="ws-modal-close-btn"
              onClick={() => setSelectedFindingForEvidence(null)}
              aria-label="Close"
            >
              ×
            </button>
            <div className="ws-modal-icon-badge">📋</div>
            <h2>Submit SOP Corrective Evidence</h2>
            <p className="ws-modal-subtext">
              Document containment action taken for{' '}
              <strong>{selectedFindingForEvidence.title}</strong> (
              {selectedFindingForEvidence.reference}).
            </p>

            <div className="ws-sop-modal-detail-box">
              <div>
                <strong>Location:</strong> {selectedFindingForEvidence.zone}
              </div>
              <div>
                <strong>Department:</strong> {selectedFindingForEvidence.department}
              </div>
              <div>
                <strong>Score Deduction:</strong>{' '}
                <span className="ws-sop-points">{selectedFindingForEvidence.points} marks</span>
              </div>
              {selectedFindingForEvidence.containmentAction && (
                <div>
                  <strong>Recommended Containment:</strong>{' '}
                  {selectedFindingForEvidence.containmentAction}
                </div>
              )}
            </div>

            <div className="ws-sop-form-group">
              <label>
                CORRECTIVE ACTION TAKEN *
                <textarea
                  rows={3}
                  value={evidenceText}
                  onChange={(e) => setEvidenceText(e.target.value)}
                  placeholder="Describe the containment steps taken"
                  className="ws-sop-textarea"
                />
              </label>
            </div>

            {!isRealMode && (
              <div className="ws-sop-form-group">
                <label className="ws-sop-checkbox-label">
                  <input
                    type="checkbox"
                    checked={evidencePhotoAttached}
                    onChange={(e) => setEvidencePhotoAttached(e.target.checked)}
                  />
                  <span>Attach photo proof (verified from mobile handheld camera)</span>
                </label>
              </div>
            )}

            <div className="ws-modal-btn-row">
              <button
                type="button"
                className="ws-btn ws-btn--outline"
                onClick={() => setSelectedFindingForEvidence(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ws-btn ws-btn--primary"
                disabled={!evidenceText.trim()}
                onClick={handleSubmitEvidence}
              >
                Submit Evidence for Review
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POPUP 2: View Submission / Verification Modal */}
      {selectedFindingForReview && (
        <div
          className="ws-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setSelectedFindingForReview(null)}
        >
          <div className="ws-modal-card ws-sop-evidence-modal" role="dialog" aria-modal="true">
            <button
              type="button"
              className="ws-modal-close-btn"
              onClick={() => setSelectedFindingForReview(null)}
              aria-label="Close"
            >
              ×
            </button>
            <div className="ws-modal-icon-badge">🔍</div>
            <h2>SOP Audit Evidence Record</h2>
            <p className="ws-modal-subtext">
              Status: <strong>{selectedFindingForReview.status}</strong>
            </p>

            <div className="ws-sop-modal-detail-box">
              <div>
                <strong>Finding:</strong> {selectedFindingForReview.title}
              </div>
              <div>
                <strong>Reference:</strong> {selectedFindingForReview.reference}
              </div>
              <div>
                <strong>Department & Zone:</strong> {selectedFindingForReview.department} (
                {selectedFindingForReview.zone})
              </div>
              <div>
                <strong>Submitted At:</strong>{' '}
                {selectedFindingForReview.evidenceSubmittedAt ||
                  (isRealMode ? '—' : '18 Nov, 16:40')}
              </div>
              <div>
                <strong>Evidence Note:</strong>{' '}
                {selectedFindingForReview.evidenceNote ||
                  (isRealMode ? '—' : 'Action performed as per standard operating protocol.')}
              </div>
            </div>

            <div className="ws-modal-btn-row">
              <button
                type="button"
                className="ws-btn ws-btn--primary"
                onClick={() => setSelectedFindingForReview(null)}
              >
                Close Record
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POPUP 3: Checklist Modal */}
      {checklistOpen && (
        <div
          className="ws-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setChecklistOpen(false)}
        >
          <div className="ws-modal-card ws-sop-checklist-modal" role="dialog" aria-modal="true">
            <button
              type="button"
              className="ws-modal-close-btn"
              onClick={() => setChecklistOpen(false)}
              aria-label="Close"
            >
              ×
            </button>
            <div className="ws-modal-icon-badge">📑</div>
            <h2>Warehouse SOP Standard Checklist</h2>
            <p className="ws-modal-subtext">
              Daily operational compliance standards for shift staff.
            </p>

            <div className="ws-sop-checklist-items">
              {isRealMode && !sopChecklist.length && <p>No checklist items recorded.</p>}
              {isRealMode ? (
                sopChecklist.map((item) => (
                  <div key={item.code} className="ws-sop-checklist-item">
                    <input
                      type="checkbox"
                      checked={item.isChecked}
                      onChange={() => {
                        void toggleSopChecklist(item.code)
                      }}
                    />
                    <div>
                      <strong>{item.title}</strong>
                      <p>{item.description}</p>
                      <small style={{ color: 'var(--ws-muted)' }}>
                        Updated by {item.updatedBy} · {item.updatedAt}
                      </small>
                    </div>
                  </div>
                ))
              ) : (
                <>
                  <div className="ws-sop-checklist-item">
                    <input type="checkbox" defaultChecked />
                    <div>
                      <strong>SOP-01 · Bulk-bin hygiene & crate cleanliness</strong>
                      <p>Wash and disinfect produce crates before refilling with fresh stock.</p>
                    </div>
                  </div>
                  <div className="ws-sop-checklist-item">
                    <input type="checkbox" defaultChecked />
                    <div>
                      <strong>SOP-02 · Expiry date monitoring & FIFO rotation</strong>
                      <p>Rotate oldest goods to front. Quarantine items within 48h of expiry.</p>
                    </div>
                  </div>
                  <div className="ws-sop-checklist-item">
                    <input type="checkbox" defaultChecked />
                    <div>
                      <strong>SOP-03 · Date identification & barcode labels</strong>
                      <p>Every stored carton must have visible thermal label and SKU barcode.</p>
                    </div>
                  </div>
                  <div className="ws-sop-checklist-item">
                    <input type="checkbox" defaultChecked />
                    <div>
                      <strong>SOP-04 · Chemical & Food Segregation</strong>
                      <p>Store cleaning liquids on isolated lower shelves in Zone I only.</p>
                    </div>
                  </div>
                  <div className="ws-sop-checklist-item">
                    <input type="checkbox" defaultChecked />
                    <div>
                      <strong>SOP-05 · Meat & Seafood drip tray containment</strong>
                      <p>Never store raw poultry directly above prepared foods or fish.</p>
                    </div>
                  </div>
                  <div className="ws-sop-checklist-item">
                    <input type="checkbox" defaultChecked />
                    <div>
                      <strong>SOP-06 · Chiller & Freezer temperature logging</strong>
                      <p>Log freezer temperatures morning and evening (-18°C target).</p>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="ws-modal-btn-row">
              <button
                type="button"
                className="ws-btn ws-btn--primary"
                onClick={() => setChecklistOpen(false)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation feedback */}
      {successModal && (
        <WarehouseConfirmModal
          title={successModal.title}
          description={successModal.detail}
          badgeText={successModal.badge}
          backLabel="Back to SOP"
          onClose={() => setSuccessModal(null)}
        />
      )}
    </div>
  )
}
