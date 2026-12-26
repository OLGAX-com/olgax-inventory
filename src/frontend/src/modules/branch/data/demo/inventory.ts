import { stockStatus } from '../../services/branchRules'
import type { InventoryItem } from '../../services/branchViews'

const sampleItem = (
  sku: string,
  name: string,
  category: string,
  quantity: number,
  threshold: number,
): InventoryItem => {
  const status = stockStatus({ quantity, threshold })
  return {
    sku,
    name,
    category,
    quantity,
    threshold,
    status,
    notes: status === 'Available' ? '—' : 'Replenishment needed',
  }
}

export const demoInventory = [
  sampleItem('SKU-001', 'Milk', 'Dairy', 2, 10),
  sampleItem('SKU-002', 'Rice', 'Grains', 48, 10),
  sampleItem('SKU-003', 'Sugar', 'Pantry', 0, 10),
  sampleItem('SKU-004', 'Tea', 'Beverages', 12, 10),
  sampleItem('SKU-005', 'Flour', 'Baking', 6, 10),
  sampleItem('SKU-006', 'Eggs', 'Dairy', 24, 10),
  sampleItem('SKU-007', 'Oil', 'Pantry', 0, 10),
]
