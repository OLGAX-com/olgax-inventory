import type { CatalogItem, Stock } from '../../real/branchApi'
import { ManagerDialog } from '../../real/ManagerDialog'
import { Detail } from '../ui/BranchUI'

export function ProductDetails({
  product,
  stock,
  onClose,
}: {
  product: CatalogItem
  stock?: Stock
  onClose: () => void
}) {
  return (
    <ManagerDialog title="Product details" onClose={onClose}>
      <h3>{product.name}</h3>
      <p>{product.category}</p>
      <Detail label="SKU" value={product.sku} />
      <Detail label="Barcode" value={product.barcode ?? 'Not provided'} />
      <Detail label="Status" value={product.status} />
      <Detail label="Branch stock" value={stock?.quantity ?? 'Not recorded'} />
      <Detail label="Low-stock threshold" value={stock?.threshold ?? 'Not recorded'} />
    </ManagerDialog>
  )
}
