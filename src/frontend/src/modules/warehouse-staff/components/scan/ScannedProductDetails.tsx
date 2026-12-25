import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import type { WarehouseProduct } from '../../types/warehouseStaffTypes'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'

export function ScannedProductDetails({ product }: { product?: WarehouseProduct }) {
  const { products, isRealMode } = useWarehouseStaff()
  const details = product
    ? [
        ['BARCODE', product.barcode],
        ['SUPPLIER', product.supplier],
        ['CURRENT STOCK', `${product.stock} units`],
        ['BATCH NUMBER', product.batch],
        ['EXPIRY DATE', product.expiry],
        ['ASSIGNED BIN', `${product.zoneEmoji} ${product.zone} / ${product.bin}`],
      ]
    : []

  return (
    <WarehouseStaffPanel
      title="Scanned product details"
      description={isRealMode ? 'Warehouse catalog' : 'Central Warehouse sample catalog'}
    >
      {!product ? (
        <p>
          {products.length
            ? 'Identify a product to see its stock and location.'
            : 'No stock records available.'}
        </p>
      ) : (
        <>
          <div className="ws-product-hero">
            <div className="ws-product-hero-info">
              <div className="ws-product-hero-icon">{product.zoneEmoji}</div>
              <div>
                <strong>{product.name}</strong>
                <small>
                  {product.sku} · {product.category}
                </small>
              </div>
            </div>
            <span className="ws-pill ws-pill--green">✓ Verified</span>
          </div>

          {details.map(([label, value]) => (
            <div className="ws-kv-row" key={label}>
              <small>{label}</small>
              <strong>{value}</strong>
            </div>
          ))}

          <div
            style={{
              marginTop: '14px',
              padding: '10px 14px',
              borderRadius: '8px',
              background: 'var(--ws-green-light)',
              color: 'var(--ws-green)',
              fontSize: '11px',
              fontWeight: 600,
            }}
          >
            {isRealMode ? product.status : '✓ Product verified — ready for putaway'}
          </div>
        </>
      )}
    </WarehouseStaffPanel>
  )
}
