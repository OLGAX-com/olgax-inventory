import { useState } from 'react'
import { ExceptionForm } from '../components/exceptions/ExceptionForm'
import {
  ExceptionGuide,
  ExceptionReports,
  ManagerInstructions,
  SafetyNotice,
} from '../components/exceptions/ExceptionSections'
import { StaffDialog, StaffMetrics, StaffPill, StaffTitle } from '../components/StaffUI'
import { demoExceptionDraft, demoInstructions } from '../data/demo/exceptions'
import { useStaff } from '../data/staffStore'
import { exceptionNote, type ExceptionDraft } from '../services/staffRules'

export function Exceptions() {
  const { exceptions, products, addException } = useStaff()
  const [accepted, setAccepted] = useState<string[]>([])
  const [done, setDone] = useState('')

  function send(draft: ExceptionDraft) {
    addException({
      id: `EXC-${Date.now().toString().slice(-5)}`,
      sku: draft.sku,
      product: products.find((product) => product.sku === draft.sku)?.name ?? '',
      type: draft.type,
      qty: Number(draft.quantity),
      date: new Date().toLocaleString(),
      status: 'Sent to Manager',
      batch: draft.batch,
      note: exceptionNote(draft),
    })
    setDone('Exception report sent!')
  }

  return (
    <>
      <StaffTitle
        eyebrow="exceptions"
        title="Exceptions & Staff Actions"
        description="Report damaged or expiring stock and respond to Branch Manager instructions."
      />
      <StaffMetrics
        cards={[
          { title: 'OPEN EXCEPTIONS', value: '06', detail: 'Needs review' },
          {
            title: 'REPORTS SENT',
            // The sample branch already sent nine reports that are not in the list.
            value: String(exceptions.length + 9),
            detail: 'To Branch Manager',
          },
          { title: 'MANAGER TASKS', value: '03', detail: 'Awaiting response' },
          { title: 'RESOLVED CASES', value: '09', detail: 'Previously completed' },
        ]}
      />
      <SafetyNotice />
      <ManagerInstructions toReview={demoInstructions.length - accepted.length}>
        {demoInstructions.map((item) => (
          <article key={item.id} className={`bs-instruction bs-instruction--${item.tone}`}>
            <div>
              <strong>{item.title}</strong>
              <small>
                {item.product} · {item.detail}
              </small>
              <p>{item.text}</p>
            </div>
            <div>
              <StaffPill status={item.status} />
              <button
                type="button"
                className="bs-primary"
                onClick={() => {
                  setAccepted((ids) => [...ids, item.id])
                  setDone('Task acknowledged')
                }}
                disabled={accepted.includes(item.id)}
              >
                {accepted.includes(item.id) ? 'Acknowledged' : item.action}
              </button>
            </div>
          </article>
        ))}
      </ManagerInstructions>
      <div className="bs-grid bs-two-cols">
        <ExceptionForm products={products} initial={demoExceptionDraft} onSend={send} />
        <ExceptionGuide />
      </div>
      <ExceptionReports exceptions={exceptions} />
      {done && (
        <StaffDialog
          title={done}
          message="This browser-only demonstration recorded the acknowledgement or report locally. No real staff instruction or warehouse change was sent."
          back="Back to Exceptions"
          onClose={() => setDone('')}
        />
      )}
    </>
  )
}
