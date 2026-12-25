import { useState } from 'react'
import { MetricCard } from '../components/MetricCard'
import { FindingPill } from '../components/sop/FindingPill'
import { summarizeSopAudit } from '../components/sop/sopSummary'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseConfirmModal } from '../components/WarehousePopups'
import { useWarehouse } from '../data/warehouseStore'
import type { ManagerSopDeduction, PageNotice } from '../types/warehouseTypes'
import { datedFileName, downloadWarehouseCsv } from '../utils/warehouseExport'
import { SopFindingModal } from '../components/sop/SopFindingModal'
import { SopImprovements } from '../components/sop/SopImprovements'
import { SopDeductionsTable } from '../components/sop/SopDeductionsTable'
import { SopPriorityFindings } from '../components/sop/SopPriorityFindings'
import { SopScorecards } from '../components/sop/SopScorecards'
import { SopTabs } from '../components/sop/SopTabs'

export function SopPage() {
  const {
    sopScorecards,
    sopDeductions,
    submitSopRestorationSignoff,
    initializeSopAudit,
    requestSopFollowUp,
    isRealMode,
  } = useWarehouse()

  const summary = summarizeSopAudit(sopScorecards, sopDeductions)
  const maxScore = summary.maxScore || (isRealMode ? 0 : 100)

  const [activeTab, setActiveTab] = useState<
    'overview' | 'deductions' | 'improvements' | 'warnings'
  >('overview')
  const [selectedDeduction, setSelectedDeduction] = useState<ManagerSopDeduction | null>(null)
  const [initializingSop, setInitializingSop] = useState(false)
  const [confirmNotice, setConfirmNotice] = useState<PageNotice | null>(null)

  const handleInitializeSop = async () => {
    setInitializingSop(true)
    try {
      await initializeSopAudit()
      setConfirmNotice({
        title: 'SOP Audit Initialized',
        desc: 'Loaded the 4 department SOP scorecards (10 zones) and audit findings into PostgreSQL.',
      })
    } catch {
      // Provider reports the error.
    } finally {
      setInitializingSop(false)
    }
  }

  const handleApproveRestoration = async (ded: ManagerSopDeduction) => {
    if ((await submitSopRestorationSignoff(ded.id)) === false) return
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
                datedFileName('warehouse-sop-audit'),
                [
                  'Finding ID',
                  'Criterion',
                  'Department',
                  'Zone',
                  'Points',
                  'Assigned Staff',
                  'Status',
                  'Evidence Note',
                ],
                sopDeductions.map((d) => [
                  d.id,
                  d.criterion,
                  d.department,
                  d.zone,
                  d.marksDeducted,
                  d.assignedStaff,
                  d.status,
                  d.evidenceNote || '',
                ]),
              )
              setConfirmNotice({
                title: 'SOP Audit Exported',
                desc: 'Compliance findings exported to CSV.',
              })
            }}
          >
            Export audit
          </button>
          <button
            type="button"
            className="wm-btn wm-btn--primary wm-btn--sm"
            onClick={() => {
              if (isRealMode) {
                void requestSopFollowUp()
                  .then(() =>
                    setConfirmNotice({
                      title: 'Follow-up Requested',
                      desc: 'Recorded the follow-up in the audit trail.',
                    }),
                  )
                  .catch(() => {
                    /* Provider shows the error. */
                  })
                return
              }
              setConfirmNotice({
                title: 'Follow-up Requested',
                desc: 'Submitted restoration review request to Operations Admin.',
              })
            }}
          >
            Request follow-up
          </button>
        </div>
      </div>

      {/* Light blue context bar */}
      <div
        className="wm-notice-strip wm-notice-strip--blue"
        style={{ justifyContent: 'space-between' }}
      >
        <div>
          <strong className="wm-d-block" style={{ color: 'var(--wm-text)' }}>
            SOP-WH-019 · Admin audit · 18 Nov 2026
          </strong>
          <small className="wm-td-muted">
            {isRealMode && !sopScorecards.length
              ? 'No department scorecards recorded yet · Initialize SOP audit baseline'
              : `Central Warehouse · ${sopScorecards.length || 4} departments · 10 zones · Example rubric: 25 marks per department`}
          </small>
        </div>
        <span style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.04em' }}>
          {isRealMode ? 'LIVE POSTGRESQL AUDIT' : 'EXAMPLE AUDIT DATA'}
        </span>
      </div>

      {isRealMode && !sopScorecards.length && (
        <div
          className="wm-card"
          style={{
            padding: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <strong>No department SOP scorecards recorded in PostgreSQL yet</strong>
            <p className="wm-td-muted" style={{ margin: '4px 0 0' }}>
              Initialize the 4 department scorecards (Vegetable &amp; Fresh Foods, Dry department,
              Meat &amp; Seafood, Hot Kitchen) across all 10 zones.
            </p>
          </div>
          <button
            type="button"
            className="wm-btn wm-btn--primary"
            disabled={initializingSop}
            onClick={() => {
              void handleInitializeSop()
            }}
          >
            {initializingSop ? 'Initializing…' : 'Initialize SOP Audit'}
          </button>
        </div>
      )}

      <div className="wm-metrics-grid">
        <MetricCard
          tone="blue"
          title="Current SOP score"
          value={`${summary.score} / ${maxScore}`}
          foot="Admin-published · Example target 85"
          icon="sop"
        />
        <MetricCard
          tone="red"
          title="Marks deducted"
          value={`-${summary.deducted}`}
          foot={<>{sopDeductions.length} recorded audit findings</>}
          icon="alert"
        />
        <MetricCard
          tone="green"
          title="Marks restored"
          value={`+${summary.restoredMarks}`}
          foot={<>{summary.restoredFindings.length} admin-verified improvements</>}
          icon="check"
        />
        <MetricCard
          tone="red"
          title="Open warnings"
          value={String(summary.openFindings.length).padStart(2, '0')}
          foot={
            summary.openFindings.length > 0
              ? `${summary.criticalCount} critical · ${summary.warningCount} warning`
              : 'No open warnings'
          }
          icon="bell"
        />
      </div>

      {/* 4 SOP Tabs */}
      <SopTabs activeTab={activeTab} setActiveTab={setActiveTab} summary={summary} />

      {activeTab === 'overview' && (
        <>
          <SopScorecards />

          <SopPriorityFindings summary={summary} setSelectedDeduction={setSelectedDeduction} />
        </>
      )}

      {activeTab === 'deductions' && (
        <SopDeductionsTable setSelectedDeduction={setSelectedDeduction} />
      )}

      {activeTab === 'improvements' && (
        <SopImprovements summary={summary} setSelectedDeduction={setSelectedDeduction} />
      )}

      {activeTab === 'warnings' && (
        <section className="wm-card">
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>
            Open Compliance Warnings ({summary.openFindings.length})
          </h3>
          <div className="wm-callout-box">
            {summary.openFindings.length === 0 && (
              <p className="wm-td-muted" style={{ margin: 0 }}>
                No open compliance warnings.
              </p>
            )}
            {summary.openFindings.map((item) => (
              <div className="wm-callout-row" key={item.id}>
                <span>
                  {item.criterion} ({item.zone})
                </span>
                <button
                  type="button"
                  className="wm-link-btn"
                  onClick={() => setSelectedDeduction(item)}
                >
                  <FindingPill status={item.status} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {sopScorecards.length > 0 && (
        <div className="wm-two-col">
          <div className="wm-card">
            <h4 style={{ fontSize: '14px', fontWeight: 700 }}>How the score is calculated</h4>
            <p className="wm-td-muted" style={{ lineHeight: 1.7 }}>
              {maxScore} base marks
              <br />−{summary.deducted} admin-recorded deductions
              <br />+{summary.restoredMarks} admin-verified restoration
              <br />
              <strong>
                = {summary.score} / {maxScore} current warehouse score
              </strong>
            </p>
          </div>
          <div className="wm-card">
            <h4 style={{ fontSize: '14px', fontWeight: 700 }}>Next audit follow-up</h4>
            <p className="wm-td-muted" style={{ lineHeight: 1.7 }}>
              Last audit: Admin · 18 Nov 2026
              <br />
              Follow-up due: 20 Nov 2026
              <br />
              Pending evidence: Freezer inspection log
              <br />
              Score authority: Admin only
            </p>
          </div>
        </div>
      )}

      {selectedDeduction && (
        <SopFindingModal
          setSelectedDeduction={setSelectedDeduction}
          selectedDeduction={selectedDeduction}
          handleApproveRestoration={handleApproveRestoration}
        />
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
