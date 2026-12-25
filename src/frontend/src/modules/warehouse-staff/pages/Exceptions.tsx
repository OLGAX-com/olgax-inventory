import { useState, type ComponentProps } from 'react'
import { DetailRow } from '../components/DetailRow'
import { ExceptionHistory } from '../components/exceptions/ExceptionHistory'
import { ExceptionReportForm } from '../components/exceptions/ExceptionReportForm'
import type { ExceptionDraft } from '../components/exceptions/exceptionReport'
import { HandlingProcedure } from '../components/exceptions/HandlingProcedure'
import { ManagerInstructions } from '../components/exceptions/ManagerInstructions'
import { WarehouseStaffTitle, WarehouseStaffMetrics } from '../components/WarehouseStaffChrome'
import { WarehouseConfirmModal } from '../components/WarehouseStaffPopups'
import { useWarehouseStaff } from '../data/warehouseStaffStore'
import type { ManagerInstruction, WarehouseProduct } from '../types/warehouseStaffTypes'

type Feedback = Omit<ComponentProps<typeof WarehouseConfirmModal>, 'backLabel' | 'onClose'>

export function Exceptions() {
  const { isRealMode, exceptions, managerInstructions, acknowledgeInstruction } =
    useWarehouseStaff()
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const waitingInstructions = managerInstructions.filter((item) => !item.acknowledged).length

  async function acknowledge(instruction: ManagerInstruction) {
    if ((await acknowledgeInstruction(instruction.id)) === false) return
    setFeedback({
      title: 'Task acknowledged!',
      badgeText: `${instruction.tag.toUpperCase()} ACKNOWLEDGED`,
      description: isRealMode
        ? instruction.detail
        : `Task acknowledged for ${instruction.product}. Proceed with quarantine isolation.`,
      summaryTitle: 'TASK INSTRUCTION',
      summaryBadge: 'Acknowledged',
      details: (
        <>
          <DetailRow label="Task">{instruction.title}</DetailRow>
          <DetailRow label="Target Product">{instruction.product}</DetailRow>
          <DetailRow label="Instructions">{instruction.note}</DetailRow>
        </>
      ),
      tone: instruction.tone === 'red' ? 'red' : 'blue',
      footNote: isRealMode
        ? undefined
        : 'Acknowledging this instruction flags the task as in-progress. Record destruction or return manifests separately.',
    })
  }

  function confirmReport(caseId: string, report: ExceptionDraft, product: WarehouseProduct) {
    setFeedback({
      title: 'Exception report sent!',
      badgeText: 'EXCEPTION REPORT SENT',
      description:
        'The exception has been sent to the Warehouse Manager. Review status in the history table below.',
      summaryTitle: 'REPORT SUMMARY',
      summaryBadge: 'Pending Review',
      details: (
        <>
          <DetailRow label="Case Reference">{caseId}</DetailRow>
          <DetailRow label="Product">{product.name}</DetailRow>
          <DetailRow label="Exception Type">{report.type}</DetailRow>
          <DetailRow label="Affected Quantity">{report.quantity} units</DetailRow>
          <DetailRow label="Batch / Expiry">
            {report.batch} · {report.expiryDate}
          </DetailRow>
        </>
      ),
      tone: 'green',
      footNote: isRealMode ? undefined : 'This is recorded in your browser-local workspace.',
    })
  }

  return (
    <>
      <WarehouseStaffTitle
        eyebrow="EXCEPTIONS"
        title="Warehouse Product Exceptions"
        description="Report damaged, expired and near-expiry goods, isolate stock and respond to Warehouse Manager tasks."
      />

      <WarehouseStaffMetrics
        cards={[
          {
            title: 'OPEN EXCEPTIONS',
            value: isRealMode
              ? String(exceptions.filter((e) => e.status !== 'Resolved').length)
              : '04',
            caption: 'Damage or expiry checks',
            accentColor: '#bd4850',
          },
          {
            title: 'REPORTS SUBMITTED',
            value: String(isRealMode ? exceptions.length : 12 + exceptions.length - 3),
            caption: 'To Warehouse Manager',
            accentColor: '#2563eb',
          },
          {
            title: 'MANAGER INSTRUCTIONS',
            value: String(managerInstructions.length).padStart(2, '0'),
            caption: `${waitingInstructions} awaiting response`,
            accentColor: '#a76813',
          },
          {
            title: 'RESOLVED CASES',
            value: isRealMode
              ? String(exceptions.filter((e) => e.status === 'Resolved').length)
              : '09',
            caption: 'Previously completed',
            accentColor: '#15803d',
          },
        ]}
      />

      <div className="ws-warning-box">
        <strong>! &nbsp; SAFETY & QUARANTINE FIRST</strong>
        <p style={{ margin: '4px 0 0' }}>
          Quarantine goods on arrival or in storage. Staff can acknowledge a manager task, but
          return, removal and disposal require approval and a recorded action.
        </p>
      </div>

      <ManagerInstructions onAcknowledge={acknowledge} />

      <div className="ws-grid-2">
        <ExceptionReportForm onSent={confirmReport} />
        <HandlingProcedure />
      </div>

      <ExceptionHistory />

      <div className="ws-info-box">
        <span>◈</span>
        <p>
          Manager approval and a recorded stock movement are required before returning, disposing of
          or writing off stock.
        </p>
      </div>

      {feedback && (
        <WarehouseConfirmModal
          {...feedback}
          backLabel="Back to Exceptions"
          onClose={() => setFeedback(null)}
        />
      )}
    </>
  )
}
