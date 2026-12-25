import { useState, type FormEvent } from 'react'
import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import { warehouseLimits } from '../../../warehouse/warehouseLimits'
import { outstandingQuantity } from '../../../warehouse/components/requests/goodsReceiptRules'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'
import { ReceiptTable } from './ReceiptTable'
import { openLines, readOrderLines, readRequestLine } from './receiptLines'

export function ReceivingPanel() {
  const { live, products } = useWarehouseStaff()
  const [reference, setReference] = useState('')
  const [message, setMessage] = useState('')
  if (!live) return null

  const orders = live.inboundPurchaseOrders?.filter((order) => openLines(order).length > 0) ?? []
  const requests = live.replenishments?.filter((item) => item.status !== 'Received') ?? []
  const order = orders.find((item) => item.reference === reference)
  const request = requests.find((item) => item.id === reference)
  const outstanding = openLines(order)

  async function receive(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const lines = order ? readOrderLines(form, outstanding) : readRequestLine(form, products)
    if (!lines.length) return setMessage('Enter at least one received quantity.')
    setMessage('')
    const saved = await live?.receive({
      linkedReference: reference,
      supplierName: order?.supplierName ?? String(form.get('supplier')).trim(),
      lines,
    })
    if (saved) {
      setReference('')
      setMessage('Receipt recorded.')
    }
  }

  return (
    <WarehouseStaffPanel
      title="Receive inbound goods"
      description="Record received units against a purchase order or replenishment request."
    >
      {!orders.length && !requests.length ? (
        <p>No outstanding deliveries.</p>
      ) : (
        <form className="ws-form-grid" onSubmit={(event) => void receive(event)}>
          <label className="ws-col-full">
            Delivery reference
            <select
              value={reference}
              required
              onChange={(e) => {
                setReference(e.target.value)
                setMessage('')
              }}
            >
              <option value="">Select delivery</option>
              {orders.map((item) => (
                <option key={item.id} value={item.reference}>
                  {item.reference} · {item.supplierName} · {item.status}
                </option>
              ))}
              {requests.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.id} · {item.items} · {item.qty} · {item.status}
                </option>
              ))}
            </select>
          </label>
          {outstanding.map((line) => (
            <div key={reference + line.productCode} className="ws-form-grid ws-col-full">
              <label>
                {line.productCode} · {line.productName} · {outstandingQuantity(line)} {line.unit}{' '}
                outstanding
                <input
                  type="number"
                  min="0"
                  max={outstandingQuantity(line)}
                  name={'qty-' + line.productCode}
                />
              </label>
              <label>
                Batch number
                <input name={'batch-' + line.productCode} maxLength={warehouseLimits.batchLength} />
              </label>
            </div>
          ))}
          {request && (
            <div key={reference} className="ws-form-grid ws-col-full">
              <label>
                Stock item
                <select name="sku" required>
                  <option value="">Select SKU</option>
                  {products.map((product) => (
                    <option key={product.sku} value={product.sku}>
                      {product.sku} · {product.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Supplier
                <input name="supplier" required maxLength={warehouseLimits.supplierLength} />
              </label>
              <label>
                Outstanding units
                <input name="ordered" type="number" min="1" required />
              </label>
              <label>
                Received units
                <input name="received" type="number" min="1" required />
              </label>
              <label>
                Batch number
                <input name="batch" maxLength={warehouseLimits.batchLength} />
              </label>
            </div>
          )}
          {(order || request) && (
            <button type="submit" className="ws-btn-primary">
              Record receipt
            </button>
          )}
        </form>
      )}
      {message && <p role="status">{message}</p>}
      <ReceiptTable />
    </WarehouseStaffPanel>
  )
}
