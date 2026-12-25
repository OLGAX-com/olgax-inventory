import { useState } from 'react'
import { matchesSearch } from '../../../../utils/search'
import { useWarehouseStaff } from '../../data/warehouseStaffStore'
import { StatusPill } from '../StatusPill'
import { storageColours } from '../statusColours'
import { WarehouseStaffPanel } from '../WarehouseStaffChrome'
import { ZoneFilterModal } from '../WarehouseStaffPopups'

export function ProductLocator() {
  const { products, isRealMode } = useWarehouseStaff()
  const [search, setSearch] = useState('')
  const [zone, setZone] = useState('All')
  const [zonesOpen, setZonesOpen] = useState(false)
  const matches = products.filter(
    (product) =>
      matchesSearch(search, [product.name, product.sku, product.barcode, product.bin]) &&
      (zone === 'All' || (isRealMode ? product.zoneCode : product.zone) === zone),
  )

  return (
    <>
      <WarehouseStaffPanel
        title="Find Product Storage Location"
        description="Quick reference for product storage; each location includes a zone, rack and bin."
        extra={
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="ws-btn-secondary"
              style={{ fontSize: '12px', padding: '6px 12px' }}
              onClick={() => setZonesOpen(true)}
            >
              Zone: {zone} &nbsp; ▾
            </button>
            {(zone !== 'All' || search) && (
              <button
                type="button"
                className="ws-btn-secondary"
                style={{ fontSize: '12px', padding: '6px 12px' }}
                onClick={() => {
                  setZone('All')
                  setSearch('')
                }}
              >
                Reset Filters
              </button>
            )}
          </div>
        }
      >
        <div style={{ marginBottom: '16px' }}>
          <input
            style={{
              width: '100%',
              maxWidth: '420px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: '1px solid var(--ws-border)',
              background: 'var(--ws-soft)',
              color: 'var(--ws-fg)',
              fontSize: '13px',
              outline: 'none',
            }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product name, SKU or barcode…"
            aria-label="Search product locations"
          />
        </div>

        <div className="ws-table-container">
          <table className="ws-table">
            <thead>
              <tr>
                <th>PRODUCT NAME</th>
                <th>SKU / BARCODE</th>
                <th>ASSIGNED LOCATION</th>
                <th>CURRENT QUANTITY</th>
                <th>EXPIRY DATE</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {!matches.length && (
                <tr>
                  <td colSpan={6}>No matching warehouse stock.</td>
                </tr>
              )}
              {matches.map((product) => (
                <tr key={product.sku}>
                  <td>
                    <strong>{product.name}</strong>
                  </td>
                  <td>
                    {product.sku} · {product.barcode}
                  </td>
                  <td>
                    <span style={{ fontSize: '14px', marginRight: '6px' }}>
                      {product.zoneEmoji}
                    </span>
                    {product.zone} / {product.rack} / {product.bin}
                  </td>
                  <td>{product.stock} units</td>
                  <td>{product.expiry}</td>
                  <td>
                    <StatusPill colour={storageColours[product.status]}>
                      {product.status}
                    </StatusPill>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: '12px',
            color: 'var(--ws-muted)',
            fontSize: '12px',
          }}
        >
          <span>
            Showing {matches.length} of {products.length} products
          </span>
          {!isRealMode && <span>Baseline Warehouse Logistics Master Index</span>}
        </div>
      </WarehouseStaffPanel>
      {zonesOpen && (
        <ZoneFilterModal
          selectedZone={zone}
          onSelectZone={setZone}
          onClose={() => setZonesOpen(false)}
        />
      )}
    </>
  )
}
