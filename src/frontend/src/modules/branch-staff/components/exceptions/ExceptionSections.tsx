import type { ReactNode } from 'react'
import type { StaffException } from '../../types/staffTypes'
import { StaffPanel, StaffPill, StaffTable } from '../StaffUI'

export function SafetyNotice() {
  return (
    <div className="bs-safety">
      <strong>! &nbsp; SAFETY FIRST</strong>
      <p>
        Expired or damaged goods must be isolated from sale. Accepting a task does not complete
        removal or apply an offer.
      </p>
    </div>
  )
}

export function ManagerInstructions({
  toReview,
  children,
}: {
  toReview: number
  children: ReactNode
}) {
  return (
    <StaffPanel
      title="Instructions from Branch Manager"
      description="Acknowledge your assigned tasks, then record the completed action separately."
      extra={<span className="bs-small-tag">{toReview} to review</span>}
    >
      <div className="bs-list">{children}</div>
    </StaffPanel>
  )
}

const guidelines = [
  ['Damaged products', 'Isolate goods, record quantity and notify your manager.', '!'],
  ['Expired products', 'Stop sale. Never offer expired items. Start removal request.', '×'],
  ['Near-expiry products', 'Inform manager. Use an offer only after approval.', '!'],
]

export function ExceptionGuide() {
  return (
    <StaffPanel title="Exception handling" description="Choose the right action for each issue.">
      <div className="bs-action-list">
        {guidelines.map(([name, description, icon]) => (
          <div className="bs-guideline" key={name}>
            <i>{icon}</i>
            <span>
              <strong>{name}</strong>
              <small>{description}</small>
            </span>
          </div>
        ))}
      </div>
      <div className="bs-info">
        <strong>REPORT + REVIEW + ACTION</strong>
        <p>
          Staff reports the issue. Manager decides what to do. Staff accepts and completes the
          approved task with a record.
        </p>
      </div>
    </StaffPanel>
  )
}

export function ExceptionReports({ exceptions }: { exceptions: StaffException[] }) {
  return (
    <>
      <StaffPanel
        title="My Reports & Task Activity"
        description="Track submitted issues and manager instructions"
      >
        <StaffTable columns={['REFERENCE / PRODUCT', 'EXCEPTION', 'QTY', 'REPORTED', 'STATUS']}>
          {exceptions.map((exception) => (
            <tr key={exception.id}>
              <td>
                <strong>
                  {exception.id} · {exception.product}
                </strong>
              </td>
              <td>{exception.type}</td>
              <td>{exception.qty} units</td>
              <td>{exception.date}</td>
              <td>
                <StaffPill status={exception.status} />
              </td>
            </tr>
          ))}
        </StaffTable>
      </StaffPanel>
      <div className="bs-info">
        Accepting manager tasks does not mean stock has been removed or an offer activated.
      </div>
    </>
  )
}
