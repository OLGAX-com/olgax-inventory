// Independent training scenario. These identifiers never refer to authenticated records.
import { inventoryProducts } from '../../data/portalData'

type Product = (typeof inventoryProducts)[number]
export type ExampleLot = Product & { lot: string; units: number; bestBefore: string; stock: string }
export type Delivery = {
  reference: string
  product: string
  lot: string
  requested: number
  status: string
  day: string
}

const stock = (units: number) =>
  units === 0 ? 'Out of stock' : units < 8 ? 'Low stock' : 'Available'

export const lots: ExampleLot[] = inventoryProducts.flatMap((product, i) => {
  const first = Math.ceil(product.qty / 2)
  return [first, product.qty - first].map((units, j) => ({
    ...product,
    units,
    lot: `PV-${100 + i * 2 + j}`,
    stock: stock(units),
    bestBefore: `2027-01-${String(3 + i * 3 + j).padStart(2, '0')}`,
  }))
})

export const deliveries: Delivery[] = lots.map((lot, i) => ({
  reference: `PV-REQ-${String(101 + i)}`,
  product: lot.name,
  lot: lot.lot,
  requested: [12, 24, 8, 18][i % 4],
  status: ['Pending', 'Approved', 'Rejected', 'Completed'][i % 4],
  day: '2026-12-' + String(1 + Math.floor(i / 2)).padStart(2, '0'),
}))

export const shifts = [
  ['Receiving', '06:00–14:00', 'Morning crew', '3'],
  ['Stock counts', '08:00–16:00', 'Inventory crew', '2'],
  ['Replenishment', '14:00–22:00', 'Evening crew', '4'],
]

export function receiptTotals() {
  const days = [...new Set(deliveries.map((row) => row.day))]
  return days.map((day) => ({
    day,
    requested: deliveries
      .filter((row) => row.day === day)
      .reduce((sum, row) => sum + row.requested, 0),
    received: deliveries
      .filter((row) => row.day === day && row.status === 'Completed')
      .reduce((sum, row) => sum + row.requested, 0),
  }))
}
