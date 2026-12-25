import { matchesSearch } from '../../../../utils/search.ts'
import type { StorageZone, WarehouseShelfRow } from '../../types/warehouseTypes'

export type ShelfFilters = {
  search: string
  zone: string
  rack: string
  status: string
  staff: string
}

export const noShelfFilters: ShelfFilters = {
  search: '',
  zone: 'All',
  rack: 'All',
  status: 'All',
  staff: 'All',
}

/** Demo shelves have only a zone name, so "ZONE-A" must also match "Zone A · Fruits". */
function isInZone(shelf: WarehouseShelfRow, zoneCode: string) {
  const zoneName = `zone ${zoneCode.replace('ZONE-', '').toLowerCase()}`
  return shelf.zoneCode === zoneCode || shelf.zoneName.toLowerCase().startsWith(zoneName)
}

export function filterShelves(shelves: WarehouseShelfRow[], filters: ShelfFilters) {
  return shelves.filter(
    (shelf) =>
      matchesSearch(filters.search, [shelf.id, shelf.product, shelf.sku]) &&
      (filters.zone === 'All' || isInZone(shelf, filters.zone)) &&
      (filters.rack === 'All' || shelf.rack === filters.rack) &&
      (filters.status === 'All' || shelf.status === filters.status) &&
      (filters.staff === 'All' || shelf.staff === filters.staff),
  )
}

/** Shelf totals of one zone. Real mode gets them from the API; Demo mode counts the shelves. */
export function zoneShelfTotals(zone: StorageZone, shelves: WarehouseShelfRow[]) {
  const zoneShelves = shelves.filter(
    (shelf) => shelf.zoneCode === zone.code || shelf.zoneName === zone.name,
  )
  const count = (status: WarehouseShelfRow['status']) =>
    zoneShelves.filter((shelf) => shelf.status === status).length
  return {
    total: zone.totalShelves ?? zoneShelves.length,
    occupied: zone.occupiedShelves ?? count('Occupied'),
    available: zone.availableShelves ?? count('Available'),
  }
}
