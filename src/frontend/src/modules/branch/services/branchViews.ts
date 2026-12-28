import type {
  StaffActivity,
  StaffException,
  StaffProduct,
  StaffRequest,
} from '../../branch-staff/types/staffTypes.ts'
import type { Entry, Stock, Workspace } from '../real/branchApi.ts'
import { isException, isLowStock, stockStatus } from './branchRules.ts'

export type InventoryItem = {
  name: string
  category: string
  sku: string
  status: ReturnType<typeof stockStatus>
  threshold: number
  quantity: number
  notes: string
}

export const productById = (data: Workspace, id: string | null) =>
  data.catalog.find((product) => product.id === id)

export const productBySku = (data: Workspace, sku: string) =>
  data.catalog.find((product) => product.sku === sku)

export const stockOf = (data: Workspace, productId: string | null) =>
  data.stocks.find((stock) => stock.skuId === productId)

export const memberName = (data: Workspace, id: string | null) =>
  data.members.find((member) => member.id === id)?.name ?? 'Branch member'

export const staffMembersOf = (data: Workspace) =>
  data.members.filter((member) => member.roles.includes('BranchStaff'))

export const initialsOf = (name: string) =>
  name
    .split(' ')
    .map((word) => word[0])
    .slice(0, 2)
    .join('')

const localTime = (utc: string) => new Date(utc).toLocaleString()

/** Joins each stock row with its product and skips products that left the catalogue. */
function stockedProducts(data: Workspace) {
  const catalog = new Map(data.catalog.map((product) => [product.id, product]))
  return data.stocks.flatMap((stock) => {
    const product = catalog.get(stock.skuId)
    return product ? [{ product, stock }] : []
  })
}

const stockNote = (stock: Stock) => (isLowStock(stock) ? 'Replenishment needed' : '—')

export const inventoryItems = (data: Workspace): InventoryItem[] =>
  stockedProducts(data).map(({ product, stock }) => ({
    name: product.name,
    sku: product.sku,
    category: product.category,
    quantity: stock.quantity,
    threshold: stock.threshold,
    status: stockStatus(stock),
    notes: stockNote(stock),
  }))

/** The API does not store supplier, batch, expiry or price for branch stock, so they stay empty. */
export const staffScanProducts = (data: Workspace): StaffProduct[] =>
  stockedProducts(data).map(({ product, stock }) => ({
    sku: product.sku,
    name: product.name,
    category: product.category,
    barcode: product.barcode ?? '',
    supplier: '',
    stock: stock.quantity,
    batch: '',
    expiry: '',
    price: '',
  }))

const productFields = (data: Workspace, entry: Entry) => {
  const product = productById(data, entry.productSkuId)
  return { sku: product?.sku ?? '', product: product?.name ?? '' }
}

export const staffActivities = (data: Workspace): StaffActivity[] =>
  data.entries
    .filter((entry) => entry.kind === 'Scan' || entry.kind === 'Count')
    .map((entry) => ({
      id: entry.id,
      ...productFields(data, entry),
      action: entry.kind,
      qty: entry.quantity,
      time: localTime(entry.createdUtc),
      status: entry.status,
    }))

export const staffExceptions = (data: Workspace): StaffException[] =>
  data.entries.filter(isException).map((entry) => ({
    id: entry.id,
    ...productFields(data, entry),
    type: entry.kind,
    qty: entry.quantity,
    date: localTime(entry.createdUtc),
    status: entry.status,
    batch: '',
    note: entry.note,
  }))

// Events are returned chronologically by the branch service.
export const latestRequestEvents = (data: Workspace) =>
  new Map(data.requestEvents?.map((event) => [event.entryId, event]))

export const staffRequests = (data: Workspace): StaffRequest[] => {
  const events = latestRequestEvents(data)
  return data.entries
    .filter((entry) => entry.kind === 'Request')
    .map((entry) => {
      const event = events.get(entry.id)
      return {
        review:
          event && event.stage !== 'Pending'
            ? { actor: event.actor, date: localTime(event.occurredUtc), comment: event.comment }
            : undefined,
        id: entry.id,
        ...productFields(data, entry),
        qty: entry.quantity,
        priority: entry.priority ?? '',
        date: localTime(entry.createdUtc),
        status: entry.status,
        note: entry.note,
      }
    })
}

export const activeProducts = (data: Workspace) =>
  data.catalog.filter((product) => product.status === 'Active')

export const categoriesOf = (data: Workspace) => [
  ...new Set(data.catalog.map((product) => product.category)),
]
