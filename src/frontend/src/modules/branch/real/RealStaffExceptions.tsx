import { useState } from 'react'
import { ExceptionForm } from '../../branch-staff/components/exceptions/ExceptionForm'
import {
  ExceptionGuide,
  ExceptionReports,
  ManagerInstructions,
  SafetyNotice,
} from '../../branch-staff/components/exceptions/ExceptionSections'
import { StaffMetrics, StaffPill, StaffTitle } from '../../branch-staff/components/StaffUI'
import {
  exceptionNote,
  exceptionTypes,
  type ExceptionDraft,
} from '../../branch-staff/services/staffRules'
import { activeProducts, productBySku, staffExceptions, stockOf } from '../services/branchViews'
import type { SaveBranchRecord, Workspace } from './branchApi'

const emptyDraft: ExceptionDraft = {
  type: 'Damaged',
  sku: '',
  batch: '',
  quantity: '',
  shelf: '',
  expiry: '',
  note: '',
}

export function RealStaffExceptions({
  data,
  actor,
  save,
}: {
  data: Workspace
  actor: string
  save: SaveBranchRecord
}) {
  const [notice, setNotice] = useState('')
  const exceptions = staffExceptions(data)
  const openReports = exceptions.filter((exception) => exception.status === 'Pending').length
  const tasks = data.entries.filter(
    (entry) => entry.kind === 'Task' && entry.recipientId === actor && entry.status !== 'Completed',
  )

  async function send(draft: ExceptionDraft) {
    setNotice('')
    const saved = await save('entries', 'POST', {
      kind: exceptionTypes[draft.type as keyof typeof exceptionTypes],
      skuId: productBySku(data, draft.sku)?.id,
      quantity: Number(draft.quantity),
      note: exceptionNote(draft),
      recipientId: null,
    })
    if (saved) setNotice('Exception report sent!')
  }

  return (
    <>
      <StaffTitle
        eyebrow="exceptions"
        title="Exceptions & Staff Actions"
        description="Report damaged or expiring stock and respond to Branch Manager instructions."
        branch={data.member.name}
      />
      <StaffMetrics
        cards={[
          { title: 'OPEN EXCEPTIONS', value: String(openReports), detail: 'Needs review' },
          {
            title: 'REPORTS SENT',
            value: String(exceptions.length),
            detail: 'To Branch Manager',
          },
          { title: 'MANAGER TASKS', value: String(tasks.length), detail: 'Awaiting response' },
          {
            title: 'RESOLVED CASES',
            value: String(exceptions.length - openReports),
            detail: 'Previously completed',
          },
        ]}
      />
      <SafetyNotice />
      <ManagerInstructions toReview={tasks.filter((task) => task.status === 'Pending').length}>
        {tasks.map((task) => (
          <article key={task.id} className="bs-instruction">
            <strong>{task.note}</strong>
            <StaffPill status={task.status} />
            <button
              disabled={task.status !== 'Pending'}
              onClick={() => void save('entries/' + task.id, 'PATCH', { status: 'Acknowledged' })}
            >
              Acknowledge
            </button>
          </article>
        ))}
        {!tasks.length && <p>No assigned tasks.</p>}
      </ManagerInstructions>
      <div className="bs-grid bs-two-cols">
        <ExceptionForm
          products={activeProducts(data)
            .filter((product) => stockOf(data, product.id))
            .map((product) => ({ ...product, batch: '' }))}
          initial={emptyDraft}
          onSend={(draft) => void send(draft)}
        />
        <ExceptionGuide />
      </div>
      <ExceptionReports exceptions={exceptions} />
      {notice && <p role="status">{notice}</p>}
    </>
  )
}
