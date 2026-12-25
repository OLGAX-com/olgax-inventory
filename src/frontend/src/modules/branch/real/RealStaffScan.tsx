import { useState } from 'react'
import type {
  StaffActivity,
  StaffException,
  StaffProduct,
} from '../../branch-staff/types/staffTypes'
import {
  StaffTitle,
  StaffMetrics,
  StaffPanel,
  StaffPill,
} from '../../branch-staff/components/StaffChrome'
import { CameraScan } from './CameraScan'

export function RealStaffScan({
  products,
  activities,
  exceptions,
  branch,
  onCount,
  onException,
  onScan,
}: {
  products: StaffProduct[]
  activities: StaffActivity[]
  exceptions: StaffException[]
  branch: string
  onCount: (sku: string, quantity: number, reason: string) => Promise<boolean>
  onException: (value: {
    kind: string
    skuId: string
    quantity: number
    note: string
  }) => Promise<boolean>
  onScan: (skuId: string) => Promise<boolean>
}) {
  const [sku, setSku] = useState(products[0]?.sku ?? '')
  const [barcode, setBarcode] = useState('')
  const [quantity, setQuantity] = useState(String(products[0]?.stock ?? ''))
  const [reason, setReason] = useState('Stock count correction')
  const [camera, setCamera] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const product = products.find((item) => item.sku === sku)

  const identify = async (value: string) => {
    const found = products.find(
      (item) =>
        item.barcode === value.trim() || item.sku.toLowerCase() === value.trim().toLowerCase(),
    )
    if (!found) {
      setError('Barcode or SKU not found in branch inventory.')
      return
    }
    setError('')
    setSku(found.sku)
    setQuantity(String(found.stock))
    await onScan(found.sku)
    setNotice(`Product identified: ${found.name}`)
  }
  const report = async (kind: string) => {
    if (!product) return
    const ok = await onException({
      kind,
      skuId: product.sku,
      quantity: 1,
      note: 'Reported from Scan Products page. Batch details unavailable.',
    })
    if (ok) setNotice(`${kind} report recorded for manager review.`)
  }

  return (
    <>
      <StaffTitle
        eyebrow="scan"
        title="Scan Products"
        description="Scan barcodes, confirm product identity and update branch inventory accurately."
      >
        <span className="bs-branch-chip">{branch}</span>
      </StaffTitle>
      <StaffMetrics
        cards={[
          {
            title: 'PRODUCTS SCANNED',
            value: String(activities.filter((item) => item.action === 'Scan').length),
            detail: 'Recorded in this branch',
          },
          {
            title: 'STOCK UPDATED',
            value: String(activities.filter((item) => item.action === 'Count').length),
            detail: 'Recorded counts',
          },
          {
            title: 'ISSUES FLAGGED',
            value: String(exceptions.filter((item) => item.status === 'Pending').length).padStart(
              2,
              '0',
            ),
            detail: 'Awaiting review',
          },
          { title: 'PENDING SYNC', value: '00', detail: 'Changes saved to branch API' },
        ]}
      />
      <div className="bs-grid bs-scan-top">
        <StaffPanel
          title="Scan barcode or QR code"
          description="Use your device camera or a connected barcode scanner."
        >
          <div className="bs-two-buttons">
            <button
              type="button"
              className={!camera ? 'bs-primary' : ''}
              onClick={() => setCamera(false)}
            >
              ▣ &nbsp; Enter Barcode
            </button>
            <button
              type="button"
              className={camera ? 'bs-primary' : ''}
              onClick={() => setCamera(true)}
            >
              ⌗ &nbsp; Camera Scan
            </button>
          </div>
          <div className="bs-scan-frame">
            <div className="bs-barcode">|||| ||| ||||| || |||||| | |||||</div>
            <span>Center the barcode inside the frame</span>
          </div>
          {camera && (
            <CameraScan
              onScan={(value) => {
                setBarcode(value)
                void identify(value)
              }}
            />
          )}
          <div className="bs-input-action">
            <input
              aria-label="Product barcode or SKU"
              value={barcode}
              placeholder="Barcode or SKU"
              onChange={(event) => setBarcode(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void identify(barcode)
              }}
            />
            <button type="button" className="bs-primary" onClick={() => void identify(barcode)}>
              Identify Product
            </button>
          </div>
          {error && (
            <p className="bs-error" role="alert">
              {error}
            </p>
          )}
          <small className="bs-muted">
            Camera scanning requires browser support and device permission.
          </small>
        </StaffPanel>
        <StaffPanel title="Product identified" description={branch}>
          {product ? (
            <>
              <div className="bs-product-identity">
                <span>▣</span>
                <div>
                  <strong>{product.name}</strong>
                  <small>
                    {product.sku} · {product.category}
                  </small>
                </div>
                <StaffPill status="Verified" />
              </div>
              {[
                ['BARCODE', product.barcode || 'Unavailable'],
                ['SUPPLIER', 'Unavailable'],
                ['CURRENT STOCK', `${product.stock} units`],
                ['BATCH', 'Unavailable'],
                ['EXPIRY DATE', 'Unavailable'],
                ['UNIT PRICE', 'Unavailable'],
              ].map(([label, value]) => (
                <div className="bs-kv" key={label}>
                  <small>{label}</small>
                  <strong>{value}</strong>
                </div>
              ))}
            </>
          ) : (
            <p>No inventory is available to identify.</p>
          )}
        </StaffPanel>
      </div>
      <div className="bs-grid bs-two-cols">
        <StaffPanel
          title="Update stock quantity"
          description="Confirm physical stock after scanning the product."
        >
          <div className="bs-form-grid">
            <label>
              CURRENT QUANTITY
              <input value={product ? `${product.stock} units` : '—'} readOnly />
            </label>
            <label>
              NEW QUANTITY
              <input
                value={quantity}
                type="number"
                min="0"
                onChange={(event) => setQuantity(event.target.value)}
              />
            </label>
            <label className="bs-full">
              EXPIRY DATE
              <input value="Unavailable" readOnly />
            </label>
            <label className="bs-full">
              REASON
              <select value={reason} onChange={(event) => setReason(event.target.value)}>
                <option>Stock count correction</option>
                <option>Stock received</option>
                <option>Stock issued</option>
              </select>
            </label>
          </div>
          <div className="bs-info">
            Expiry monitoring is not available for branch stock in the current schema.
          </div>
          <button
            type="button"
            className="bs-primary bs-wide"
            disabled={!product}
            onClick={async () => {
              if (!Number.isInteger(Number(quantity)) || Number(quantity) < 0) {
                setError('Enter a valid non-negative whole number.')
                return
              }
              if (product && (await onCount(product.sku, Number(quantity), reason)))
                setNotice(`Stock updated to ${quantity} units for ${product.name}.`)
            }}
          >
            ✓ &nbsp; Save Stock Update
          </button>
        </StaffPanel>
        <StaffPanel
          title="Report product issues"
          description="Flag damaged, expired or near-expiry stock for review."
        >
          <div className="bs-action-list">
            {[
              ['Damaged Product', 'Broken packaging, leakage or spoilage', 'Damage', '!'],
              ['Expired Product', 'Expired stock must be isolated from sale', 'Expiry', '!'],
              ['Near-Expiry Product', 'Flag items for priority review', 'Near expiry', '⌛'],
            ].map(([label, description, kind, icon]) => (
              <button
                key={kind}
                type="button"
                disabled={!product}
                onClick={() => void report(kind)}
              >
                <i>{icon}</i>
                <span>
                  <strong>{label}</strong>
                  <small>{description}</small>
                </span>
                <b>Report →</b>
              </button>
            ))}
          </div>
          <div className="bs-info">
            <strong>REPORT + REVIEW + ACTION</strong>
            <p>
              Staff reports an issue. The branch manager reviews it. Batch and expiry detail is not
              stored by the current branch schema.
            </p>
          </div>
        </StaffPanel>
      </div>
      <StaffPanel
        title="Recent scans & stock changes"
        description={`Latest recorded operations at ${branch}`}
      >
        <div className="bs-table-scroll">
          <table className="bs-table">
            <thead>
              <tr>
                <th>PRODUCT / SKU</th>
                <th>SCAN TYPE</th>
                <th>QUANTITY</th>
                <th>TIME</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {!activities.length && (
                <tr>
                  <td colSpan={5}>No recorded stock activity.</td>
                </tr>
              )}
              {activities.slice(0, 8).map((activity) => (
                <tr key={activity.id}>
                  <td>
                    <strong>
                      {activity.product} · {activity.sku}
                    </strong>
                  </td>
                  <td>{activity.action}</td>
                  <td>{activity.qty} units</td>
                  <td>{activity.time}</td>
                  <td>
                    <StaffPill status={activity.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </StaffPanel>
      {notice && <p role="status">{notice}</p>}
    </>
  )
}
