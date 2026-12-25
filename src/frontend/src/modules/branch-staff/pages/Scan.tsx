import { useState } from 'react'
import { useStaff } from '../data/staffStore'
import {
  StaffTitle,
  StaffMetrics,
  StaffPanel,
  StaffPill,
  StaffDialog,
} from '../components/StaffChrome'
export function Scan() {
  const { products, activities, exceptions, updateProduct, addException } = useStaff()
  const [sku, setSku] = useState('SKU-M01')
  const [barcode, setBarcode] = useState('')
  const [qty, setQty] = useState('50')
  const [reason, setReason] = useState('Stock count correction')
  const [dialog, setDialog] = useState('')
  const [error, setError] = useState('')
  const product = products.find((p) => p.sku === sku) || products[0]
  const [camera, setCamera] = useState(false)
  function identify() {
    const p = products.find(
      (p) => p.barcode === barcode.trim() || p.sku.toLowerCase() === barcode.trim().toLowerCase(),
    )
    if (!p) {
      setError('Barcode or SKU not found in sample inventory.')
      return
    }
    setError('')
    setSku(p.sku)
    setQty(String(p.stock))
    setDialog(`Product identified: ${p.name}`)
  }
  function report(type: string) {
    addException({
      id: `EXC-${Date.now().toString().slice(-5)}`,
      product: product.name,
      sku: product.sku,
      type,
      qty: 1,
      date: new Date().toLocaleDateString(),
      status: 'Sent to Manager',
      batch: product.batch,
      note: 'Submitted from Scan Products page',
    })
    setDialog(`${type} report recorded for manager review`)
  }
  return (
    <>
      <StaffTitle
        eyebrow="scan"
        title="Scan Products"
        description="Scan barcodes, confirm product identity and update branch inventory accurately."
      />
      <StaffMetrics
        cards={[
          { title: 'PRODUCTS SCANNED', value: '48', detail: 'Today' },
          { title: 'STOCK UPDATED', value: '16', detail: 'Today' },
          {
            title: 'ISSUES FLAGGED',
            value: String(exceptions.length).padStart(2, '0'),
            detail: 'Awaiting review',
          },
          { title: 'PENDING SYNC', value: '00', detail: 'All demo changes saved locally' },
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
          {camera ? (
            <div className="bs-info">
              Camera preview and live barcode decoding are not connected in this frontend demo.
              Enter the barcode manually below.
            </div>
          ) : null}
          <div className="bs-input-action">
            <input
              aria-label="Product barcode or SKU"
              value={barcode}
              placeholder="4790123456789 or SKU-M01"
              onChange={(e) => setBarcode(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') identify()
              }}
            />
            <button type="button" className="bs-primary" onClick={identify}>
              Identify Product
            </button>
          </div>
          {error && <p className="bs-error">{error}</p>}
          <small className="bs-muted">
            Camera permission and barcode decoding require a supported device integration.
          </small>
        </StaffPanel>
        <StaffPanel title="Product identified" description="Sample branch inventory">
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
            ['BARCODE', product.barcode],
            ['SUPPLIER', product.supplier],
            ['CURRENT STOCK', `${product.stock} units`],
            ['BATCH', product.batch],
            ['EXPIRY DATE', product.expiry],
            ['UNIT PRICE', product.price],
          ].map(([k, v]) => (
            <div className="bs-kv" key={k}>
              <small>{k}</small>
              <strong>{v}</strong>
            </div>
          ))}
          <div className="bs-warning">Near expiry — inspect before stocking</div>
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
              <input value={`${product.stock} units`} readOnly />
            </label>
            <label>
              NEW QUANTITY
              <input value={qty} type="number" min="0" onChange={(e) => setQty(e.target.value)} />
            </label>
            <label className="bs-full">
              EXPIRY DATE
              <input type="date" value={product.expiry} readOnly />
            </label>
            <label className="bs-full">
              REASON
              <select value={reason} onChange={(e) => setReason(e.target.value)}>
                <option>Stock count correction</option>
                <option>Stock received</option>
                <option>Stock issued</option>
              </select>
            </label>
          </div>
          <div className="bs-info">
            Expiry monitoring: alert the branch manager before the expiry date.
          </div>
          <button
            type="button"
            className="bs-primary bs-wide"
            onClick={() => {
              if (qty.trim() === '' || !Number.isInteger(Number(qty)) || Number(qty) < 0) {
                setError('Enter a valid non-negative whole number.')
                return
              }
              updateProduct(product.sku, Number(qty))
              setError('')
              setDialog(`Stock updated to ${qty} units for ${product.name}`)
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
            <button type="button" onClick={() => report('Damaged')}>
              <i>!</i>
              <span>
                <strong>Damaged Product</strong>
                <small>Broken packaging, leakage or spoilage</small>
              </span>
              <b>Report Damage →</b>
            </button>
            <button type="button" onClick={() => report('Expired')}>
              <i>!</i>
              <span>
                <strong>Expired Product</strong>
                <small>Expired stock must be isolated from sale</small>
              </span>
              <b>Report Expiry →</b>
            </button>
            <button type="button" onClick={() => report('Near Expiry')}>
              <i>⌛</i>
              <span>
                <strong>Near-Expiry Product</strong>
                <small>Flag items for priority review</small>
              </span>
              <b>Flag for Review →</b>
            </button>
          </div>
          <div className="bs-info">
            <strong>Expiry alerts to Branch Manager</strong>
            <p>1. Scan product and confirm batch expiry date.</p>
            <p>2. Save stock update with the expiry information.</p>
            <p>3. Generate an alert when the warning period is reached.</p>
          </div>
        </StaffPanel>
      </div>
      <StaffPanel
        title="Recent scans & stock changes"
        description="Latest scanned items at Moratuwa Branch"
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
              {activities.slice(0, 8).map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>
                      {a.product} · {a.sku}
                    </strong>
                  </td>
                  <td>{a.action}</td>
                  <td>{a.qty} units</td>
                  <td>{a.time}</td>
                  <td>
                    <StaffPill status={a.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </StaffPanel>
      {dialog && (
        <StaffDialog
          title={dialog}
          message="The action has been recorded in your browser-local sample workspace."
          back="Back to Scan"
          onClose={() => setDialog('')}
        />
      )}
    </>
  )
}
