import { useWarehouse } from '../../data/warehouseStore'

export function MovementChart({
  displayMovement,
  maxBarValue,
}: {
  displayMovement: { day: string; received: number; dispatched: number }[]
  maxBarValue: number
}) {
  const { isRealMode } = useWarehouse()

  return (
    <section className="wm-card">
      <div className="wm-card-head">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Warehouse stock movement</h3>
          <p>Receipts and approved issues by request date · {displayMovement.length} days</p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <span className="wm-status-pill wm-status-pill--approved">Received</span>
          <span className="wm-status-pill wm-status-pill--blue">
            {isRealMode ? 'Issued' : 'Dispatched'}
          </span>
        </div>
      </div>

      <div className="wm-bars-row" style={{ height: '210px', paddingTop: '12px' }}>
        {displayMovement.map((d) => (
          <div key={d.day} className="wm-bar-col">
            <div className="wm-bar-pair" style={{ height: '170px', gap: '4px' }}>
              <div
                className="wm-bar-seg"
                style={{
                  height: `${Math.max(d.received > 0 ? 8 : 0, Math.round((d.received / maxBarValue) * 165))}px`,
                  backgroundColor: '#0d9488',
                }}
                title={`Received: ${d.received}`}
              />
              <div
                className="wm-bar-seg"
                style={{
                  height: `${Math.max(d.dispatched > 0 ? 8 : 0, Math.round((d.dispatched / maxBarValue) * 165))}px`,
                  backgroundColor: '#2563eb',
                }}
                title={`${isRealMode ? 'Issued' : 'Dispatched'}: ${d.dispatched}`}
              />
            </div>
            <span className="wm-bar-day-label">{d.day}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
