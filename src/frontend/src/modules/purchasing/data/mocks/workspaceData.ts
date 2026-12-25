import { dashboardData } from './dashboardData.ts'
import type { PurchasingData, Product, PurchaseOrder, OrderLine } from '../../types/domain.ts'

export const products: Product[] = [
  {
    id: 'prd-coffee',
    sku: 'SKU-C01',
    name: 'Coffee Beans 1kg',
    unit: 'bag',
    category: 'Beverages',
  },
  { id: 'prd-oil', sku: 'SKU-O02', name: 'Cooking Oil 1L', unit: 'bottle', category: 'Groceries' },
  { id: 'prd-rice', sku: 'SKU-R03', name: 'White Rice 5kg', unit: 'bag', category: 'Groceries' },
  {
    id: 'prd-cleaner',
    sku: 'SKU-CL04',
    name: 'Cleaning Liquid 1L',
    unit: 'bottle',
    category: 'Household',
  },
  { id: 'prd-tea', sku: 'SKU-T05', name: 'Ceylon Tea 500g', unit: 'pack', category: 'Beverages' },
  { id: 'prd-milk', sku: 'SKU-M06', name: 'UHT Milk 1L', unit: 'carton', category: 'Groceries' },
  { id: 'prd-soap', sku: 'SKU-S07', name: 'Laundry Soap 120g', unit: 'bar', category: 'Household' },
  { id: 'prd-flour', sku: 'SKU-F08', name: 'Wheat Flour 1kg', unit: 'pack', category: 'Groceries' },
]
const warehouses = ['Kelaniya', 'Galle', 'Kandy'].map((name) => ({
  id: `wh-${name.toLowerCase()}`,
  name: `${name} Demo Warehouse`,
}))
const orders: PurchaseOrder[] = dashboardData.orders.map((order, index) => {
  const warehouse = warehouses.find((item) => item.name === order.warehouse)!
  const received = ['Received', 'Closed'].includes(order.status)
    ? 50
    : order.status === 'Partially Received'
      ? 20
      : null
  const line: OrderLine = {
    productId: products[index % products.length].id,
    quantity: 50,
    unitPriceLkr: (order.totalLkr / 50).toFixed(2),
    receivedQuantity: received,
  }
  const steps = ['Draft', 'Approved', 'Ordered', 'Partially Received', 'Received', 'Closed']
  const completed = steps
    .slice(0, steps.indexOf(order.status) + 1)
    .filter((step) => step !== 'Partially Received' || order.status === 'Partially Received')
  return {
    ...order,
    warehouseId: warehouse.id,
    expectedOn: '',
    lines: [line],
    notes: 'Fictional university demonstration record.',
    origin: 'fixture',
    history: completed.map((title, step) => ({
      id: `${order.id}-${step}`,
      title,
      at: `${order.createdOn}T${String(9 + step).padStart(2, '0')}:00:00Z`,
      actor: 'Fictional demo history',
      note: 'Read-only fixture event, not an action performed in this browser.',
    })),
    supplierResponse:
      order.status === 'Ordered'
        ? {
            status: index % 2 ? 'Changes requested' : 'Accepted',
            at: `${order.createdOn}T14:00:00Z`,
            note: 'Fictional supplier response. Separate from the purchase order lifecycle.',
          }
        : null,
    deliveries:
      order.status === 'Partially Received'
        ? [
            {
              id: `${order.id}-delivery`,
              at: `${order.createdOn}T14:00:00Z`,
              status: 'Arrived at Warehouse',
              note: 'Supplier-reported arrival for this fixture. Does not confirm a goods receipt.',
            },
          ]
        : [],
  }
})
const offers = products.flatMap((product, index) =>
  dashboardData.suppliers.map((supplier, supplierIndex) => ({
    id: `offer-${product.id}-${supplier.id}`,
    productId: product.id,
    supplierId: supplier.id,
    unitPriceLkr:
      index === 3 && supplierIndex === 2
        ? null
        : ([2450, 720, 1850, 460, 980, 510, 160, 340][index] + supplierIndex * 35).toFixed(2),
    availableQuantity: supplierIndex === 2 ? null : 100 + index * 15,
    validUntil: '2026-12-31',
    leadTimeNote:
      supplierIndex === 2
        ? 'To be confirmed'
        : `${3 + supplierIndex} days - fictional supplier estimate`,
  })),
)
export const workspaceData: PurchasingData = {
  ...dashboardData,
  orders,
  products,
  warehouses,
  offers,
  reviewNotes: {},
  lowStockCandidates: dashboardData.lowStockCandidates.map((candidate, index) => ({
    ...candidate,
    sku: products[index % products.length].sku,
    location: warehouses[index % warehouses.length].name,
  })),
  alerts: dashboardData.lowStockCandidates.map((candidate, index) => ({
    id: candidate.id,
    productId: products[index % products.length].id,
    warehouseId: warehouses[index % warehouses.length].id,
    severity: index % 4 === 0 ? 'Critical' : index % 4 === 3 ? 'Review' : 'Low',
    state: index === 10 ? 'Reviewed' : 'Active',
    onHand: [12, 24, 18, 9][index % 4],
    reorderThreshold: 60,
    reserved: null,
  })),
  proposals: [
    ...dashboardData.lowStockCandidates.map((candidate, index) => ({
      id: `SUG-${201 + index}`,
      source: 'Suggestion' as const,
      productId: products[index % products.length].id,
      supplierId: null,
      warehouseId: warehouses[index % warehouses.length].id,
      quantity: null,
      urgency: index % 3 === 0 ? ('High' as const) : ('Normal' as const),
      state: 'Suggested' as const,
      note: `Review shortage ${candidate.id}. Required quantity is not calculated until the replenishment policy is agreed.`,
    })),
    ...dashboardData.suppliers.map((supplier, index) => ({
      id: `PROP-${101 + index}`,
      source: 'Supplier proposal' as const,
      productId: products[index].id,
      supplierId: supplier.id,
      warehouseId: warehouses[index].id,
      quantity: 50,
      urgency: 'Normal' as const,
      state: index === 1 ? ('Under review' as const) : ('Pending' as const),
      note: 'Fictional supplier proposal. Preparing a draft does not accept the proposal or approve an order.',
    })),
  ],
  notifications: [
    ...orders
      .filter((order) => order.supplierResponse)
      .map((order) => ({
        id: `notification-${order.id}-response`,
        orderId: order.id,
        kind: 'Supplier response' as const,
        title: `Supplier response - ${order.reference}`,
        body: order.supplierResponse!.status,
        at: order.supplierResponse!.at,
      })),
    ...orders.flatMap((order) =>
      order.deliveries.map((delivery) => ({
        id: `notification-${delivery.id}`,
        orderId: order.id,
        kind: 'Delivery' as const,
        title: `${delivery.status} - ${order.reference}`,
        body: delivery.note,
        at: delivery.at,
      })),
    ),
    {
      id: 'notification-demo-invoice',
      orderId: 'demo-po-2340',
      kind: 'Invoice',
      title: 'Invoice available - PO-2340',
      body: 'Fictional invoice metadata only. No payable amount or payment processing is implemented.',
      at: '2026-09-02T14:00:00Z',
      documentReference: 'DEMO-INV-2340',
    },
  ],
}
