import { WarehouseStaffPanel } from '../WarehouseStaffChrome'

const steps = [
  {
    colour: 'primary',
    title: '1. Identify & Record',
    detail: 'Record product ID, batch number, affected quantity, supplier and expiry date.',
  },
  {
    colour: 'amber',
    title: '2. Isolate Affected Items',
    detail: 'Relocate goods away from pickable stock into designated isolation bay.',
  },
  {
    colour: 'blue',
    title: '3. Notify Warehouse Manager',
    detail:
      'Submit the digital exception report. The manager evaluates supplier return vs disposal.',
  },
  {
    colour: 'green',
    title: '4. Follow Approved Action',
    detail: 'Acknowledge manager instruction, print quarantine manifest and confirm action.',
  },
]

export function HandlingProcedure() {
  return (
    <WarehouseStaffPanel
      title="Exception handling procedure"
      description="Standard operating protocols for Central Warehouse"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {steps.map((step) => (
          <div
            key={step.title}
            style={{
              padding: '14px 16px',
              borderRadius: '8px',
              background: 'var(--ws-soft)',
              border: '1px solid var(--ws-border)',
              borderLeft: `4px solid var(--ws-${step.colour})`,
            }}
          >
            <strong style={{ fontSize: '13px', display: 'block', marginBottom: '4px' }}>
              {step.title}
            </strong>
            <small style={{ color: 'var(--ws-muted)' }}>{step.detail}</small>
          </div>
        ))}
      </div>

      <div className="ws-info-box" style={{ marginTop: '16px' }}>
        <span>ℹ</span>
        <div>
          <strong>REPORT + REVIEW + ACTION</strong>
          <p>
            Staff reports the issue. Manager decides what to do. Staff accepts and completes the
            approved task with a recorded movement.
          </p>
        </div>
      </div>
    </WarehouseStaffPanel>
  )
}
