import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'
import type { FindingActions } from './findingActions'
import { FindingsTable } from './FindingsTable'
import { summariseFindings } from './findingRules'
import { SopScorecards } from './SopScorecards'

export function SopOverview(actions: FindingActions) {
  const { sopFindings, isRealMode, profile } = useWarehouseStaff()
  const { awaitingReview } = summariseFindings(sopFindings)
  return (
    <div className="ws-sop-overview-content ws-fade-in">
      <div className="ws-sop-section-header">
        <h3>Warehouse department scores · read-only</h3>
        <span>{isRealMode ? 'Recorded scores' : '4 departments · 10 zones'}</span>
      </div>

      <SopScorecards />

      <WarehouseStaffPanel
        title={'My assigned corrective actions (' + (isRealMode ? sopFindings.length : 5) + ')'}
        description={
          isRealMode
            ? profile.displayName + ' · Evidence requires review.'
            : 'Kapila Gamage · Shift actions. Evidence submission does not restore marks until admin verification.'
        }
      >
        <FindingsTable
          findings={isRealMode ? sopFindings : sopFindings.slice(0, 5)}
          firstColumn="FINDING / REFERENCE"
          emptyText="No findings assigned."
          {...actions}
        />
      </WarehouseStaffPanel>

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
            awaitingReview.length ? (
              awaitingReview.map((f) => (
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

      <div className="ws-sop-authority-box">
        <strong>
          {isRealMode ? 'Score changes require review' : 'Score changes are admin-controlled'}
        </strong>
        <p>
          You can acknowledge a finding, carry out a correction and submit evidence. Staff cannot
          modify scores.
        </p>
        {!isRealMode && (
          <small>
            Example score: 100 base − 25 deducted + 5 verified restoration = 80 / 100. Warnings do
            not create a second deduction.
          </small>
        )}
      </div>
    </div>
  )
}
