import { useState } from 'react'
import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import type { WarehouseProduct } from '../../types/warehouseStaffTypes'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'

const demoAffectedQuantity = 2

export type ProductCondition = 'Damaged' | 'Expired' | 'Near Expiry'

const conditions: {
  type: ProductCondition
  title: string
  detail: string
  action: string
  symbol: string
  colour: 'red' | 'amber'
}[] = [
  {
    type: 'Damaged',
    title: 'Damaged Product',
    detail: 'Broken packaging, leakage or torn sack',
    action: 'Report Damage',
    symbol: '!',
    colour: 'red',
  },
  {
    type: 'Expired',
    title: 'Expired Product',
    detail: 'Expired stock must be quarantined immediately',
    action: 'Report Expiry',
    symbol: '×',
    colour: 'red',
  },
  {
    type: 'Near Expiry',
    title: 'Near-Expiry Product',
    detail: 'Stock nearing shelf-life warning threshold',
    action: 'Flag for Review',
    symbol: '⌛',
    colour: 'amber',
  },
]

type Props = {
  product: WarehouseProduct
  onReported: (condition: ProductCondition, caseId: string) => void
}

export function ConditionReports({ product, onReported }: Props) {
  const { addException, isRealMode } = useWarehouseStaff()
  const [affected, setAffected] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  async function report(type: ProductCondition) {
    const quantity = isRealMode ? Number(affected) : demoAffectedQuantity
    if (!Number.isInteger(quantity) || quantity <= 0) {
      setError('Enter the affected quantity before reporting.')
      return
    }
    setError('')
    setSending(true)
    const caseId = await addException({
      sku: product.sku,
      product: product.name,
      type,
      source: 'Stored stock',
      qty: quantity,
      batch: product.batch,
      note: `Reported from Scan Products page for ${product.name}`,
      location: `${product.zone} / ${product.bin}`,
    })
    setSending(false)
    if (!caseId) return
    setAffected('')
    onReported(type, caseId)
  }

  return (
    <WarehouseStaffPanel
      title="Product condition reports"
      description="Flag damaged, expired or near-expiry goods for manager action."
    >
      {isRealMode && (
        <div className="ws-form-grid">
          <label>
            Affected units
            <input
              type="number"
              min="1"
              value={affected}
              onChange={(e) => setAffected(e.target.value)}
            />
          </label>
        </div>
      )}
      <div className="ws-action-list">
        {conditions.map((condition) => (
          <button
            key={condition.type}
            type="button"
            className="ws-action-btn"
            disabled={sending}
            onClick={() => void report(condition.type)}
          >
            <div
              className="ws-action-icon-wrap"
              style={{
                background: `var(--ws-${condition.colour}-light)`,
                color: `var(--ws-${condition.colour})`,
              }}
            >
              {condition.symbol}
            </div>
            <div className="ws-action-text">
              <strong>{condition.title}</strong>
              <small>{condition.detail}</small>
            </div>
            <span className="ws-btn-secondary" style={{ padding: '6px 12px', fontSize: '11px' }}>
              {condition.action} →
            </span>
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" style={{ color: 'var(--ws-red)', margin: '12px 0 0' }}>
          {error}
        </p>
      )}

      <div className="ws-info-box" style={{ marginTop: '16px' }}>
        <span>◈</span>
        <div>
          <strong>Expiry alerts to Warehouse Manager</strong>
          <p>1. Scan product and verify batch expiry date.</p>
          <p>2. Record stock receipt with exact destination bin.</p>
          <p>
            {isRealMode
              ? '3. Report the affected quantity for manager review.'
              : '3. Automatic alerts trigger if expiration is within critical window.'}
          </p>
        </div>
      </div>
    </WarehouseStaffPanel>
  )
}
