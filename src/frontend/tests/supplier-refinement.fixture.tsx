import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { LiveTracking } from '../src/modules/supplier/pages/LiveTracking'
import { LowStockOpportunityCard } from '../src/modules/supplier/components/LowStockOpportunityCard'
import type {
  Portal,
  PortalOrder,
  SupplierLowStockOpportunity,
} from '../src/modules/supplier/types/portal'
import '../src/modules/supplier/styles/supplier-live.css'
import '../src/modules/supplier/styles/supplier.css'

const deliveryOrder: PortalOrder = {
  id: 'delivery-1',
  reference: 'PO-DELIVERY-1',
  supplier: 'Supplier A',
  warehouse: 'Central Warehouse',
  due: null,
  issuedAt: '2026-12-20T10:00:00Z',
  response: 'Accepted',
  shipment: null,
  note: '',
  version: 4,
  lines: [
    {
      sku: 'BOX-M',
      product: 'Medium box',
      unit: 'Each',
      quantity: 12,
      unitPrice: 125,
      received: 0,
    },
    { sku: 'BOX-L', product: 'Large box', unit: 'Each', quantity: 6, unitPrice: 200, received: 0 },
  ],
  receipts: [],
  returns: [],
  received: false,
  invoicedAt: null,
  total: 2700,
  responses: [],
  shipments: [],
  canInvoice: false,
  deliveryNotes: [
    {
      id: 'dn-old',
      reference: 'DN-OLD',
      purchaseOrderReference: 'PO-DELIVERY-1',
      issuedAt: '2026-12-20T11:00:00Z',
      supplier: 'Supplier A',
      warehouse: 'Central Warehouse',
      lines: [{ sku: 'BOX-M', product: 'Medium box', unit: 'Each', quantity: 5 }],
    },
  ],
}

const invoiceOrder = (
  id: string,
  reference: string,
  invoicedAt: string | null,
  canInvoice: boolean,
): PortalOrder => ({
  id,
  reference,
  supplier: 'Supplier A',
  warehouse: 'Central Warehouse',
  due: null,
  issuedAt: '2026-12-20T10:00:00Z',
  response: 'Accepted',
  shipment: 'Dispatched',
  note: '',
  version: 7,
  lines: [
    {
      sku: 'TEA-100',
      product: 'Ceylon tea 100 g',
      unit: 'Pack',
      quantity: 10,
      unitPrice: 150.25,
      received: 10,
    },
    {
      sku: 'TEA-200',
      product: 'Ceylon tea 200 g',
      unit: 'Pack',
      quantity: 2,
      unitPrice: 240,
      received: 2,
    },
  ],
  receipts: [
    {
      reference: 'GR-1',
      date: '2026-12-21',
      sku: 'TEA-100',
      product: 'Ceylon tea 100 g',
      received: 10,
      status: 'Received',
    },
    {
      reference: 'GR-1',
      date: '2026-12-21',
      sku: 'TEA-200',
      product: 'Ceylon tea 200 g',
      received: 2,
      status: 'Received',
    },
  ],
  returns: [],
  received: true,
  invoicedAt,
  total: 1982.5,
  responses: [],
  shipments: [],
  canInvoice,
  deliveryNotes: [
    {
      id: 'dn-inv',
      reference: 'DN-INV',
      purchaseOrderReference: reference,
      issuedAt: '2026-12-20T12:00:00Z',
      supplier: 'Supplier A',
      warehouse: 'Central Warehouse',
      lines: [
        { sku: 'TEA-100', product: 'Ceylon tea 100 g', unit: 'Pack', quantity: 10 },
        { sku: 'TEA-200', product: 'Ceylon tea 200 g', unit: 'Pack', quantity: 2 },
      ],
    },
  ],
})

type Harness = {
  calls: { path: string; body: object }[]
  behavior: 'success' | 'fail' | 'pending'
  finishPending: () => void
}
declare global {
  interface Window {
    __supplierRefinementHarness: Harness
  }
}

const pendingOperation = new EventTarget()
const harness: Harness = {
  calls: [],
  behavior: 'success',
  finishPending: () => pendingOperation.dispatchEvent(new Event('finish')),
}
window.__supplierRefinementHarness = harness

export function Fixture() {
  const [orders, setOrders] = useState([
    deliveryOrder,
    invoiceOrder('invoice-1', 'PO-INVOICE-1', null, true),
    invoiceOrder('printed-1', 'PO-PRINT-1', '2026-12-21T09:00:00Z', false),
  ])
  const [error, setError] = useState('')
  const portal = {
    data: {
      profile: {
        name: 'Supplier A',
        username: 'supplier-a',
        email: '',
        phone: '',
        company: 'Supplier A',
        theme: 'light' as const,
        notifications: true,
        version: 1,
      },
      contacts: [],
      events: [],
      proposals: [],
      opportunities: [],
      drafts: null,
      orders,
    },
    error,
    busy: false,
    save: async (path: string, body: object) => {
      harness.calls.push({ path, body })
      if (harness.behavior === 'fail') {
        setError('Server validation: invoice eligibility changed.')
        return false
      }
      if (harness.behavior === 'pending')
        return await new Promise<boolean>((resolve) => {
          pendingOperation.addEventListener(
            'finish',
            () => {
              harness.behavior = 'success'
              setError('')
              if (path.endsWith('/invoice'))
                setOrders((current) =>
                  current.map((order) =>
                    order.id === 'invoice-1'
                      ? { ...order, invoicedAt: '2026-12-21T10:00:00Z', canInvoice: false }
                      : order,
                  ),
                )
              resolve(true)
            },
            { once: true },
          )
        })
      setError('')
      if (path.endsWith('/invoice'))
        setOrders((current) =>
          current.map((order) =>
            order.id === 'invoice-1'
              ? { ...order, invoicedAt: '2026-12-21T10:00:00Z', canInvoice: false }
              : order,
          ),
        )
      return true
    },
  } as Portal
  const opportunity: SupplierLowStockOpportunity = {
    id: 'opp-1',
    reference: 'OPP-1',
    productSkuId: 'sku',
    variantId: null,
    sku: 'LONG-SKU-123456789',
    productName: 'Long named synthetic storage product used for responsive alignment verification',
    unitName: 'Each',
    requiredQuantity: 12,
    createdAtUtc: '2026-12-20T10:00:00Z',
    status: 'Active',
  }
  return (
    <div className="sp-shell sp-light" style={{ maxWidth: '100%', minHeight: '100vh' }}>
      <style>{'.srm-floating-badge{display:none!important}'}</style>
      <div className="sp-workspace">
        <main className="sp-main" style={{ minWidth: 0 }}>
          <section
            className="sp-figma-card sp-low-stock-opportunities"
            aria-label="Shared product requirements"
          >
            <div className="sp-figma-card-heading">
              <h2>Product requirements shared with you</h2>
            </div>
            <LowStockOpportunityCard opportunity={opportunity} onPrepare={() => {}} />
          </section>
          <LiveTracking portal={portal} search="" />
        </main>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Fixture />)
