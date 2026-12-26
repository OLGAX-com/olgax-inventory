import type { CatalogItem } from '../../real/branchApi'
import { ManagerDialog } from '../../real/ManagerDialog'
import type { InventoryItem } from '../../services/branchViews'
import { stockLabels } from '../../services/inventory'
import { Detail } from '../ui/BranchUI'

export function ProductDetails({
  product,
  item,
  onClose,
}: {
  product?: CatalogItem
  item: InventoryItem
  onClose: () => void
}) {
  return (
    <ManagerDialog title="Product details" onClose={onClose}>
      <h3>{item.name}</h3>
      <Detail label="Category" value={item.category} />
      <Detail label="SKU" value={item.sku} />
      <Detail label="Barcode" value={product?.barcode || 'Not provided'} />
      {product && <Detail label="Product status" value={product.status} />}
      <Detail label="Branch stock" value={item.quantity} />
      <Detail label="Low-stock threshold" value={item.threshold} />
      <Detail label="Stock status" value={stockLabels[item.status]} />
      <Detail label="Notes" value={item.notes} />
    </ManagerDialog>
  )
}
