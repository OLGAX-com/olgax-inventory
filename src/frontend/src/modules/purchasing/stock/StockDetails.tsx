import { DefinitionList, Panel } from '../components/WorkspaceUI'
import { isWarehouseLowStock } from '../services/realStockPositionService'
import type { PurchasingRoute, PurchasingStockPosition } from '../types/domain'
import { ShareRequirement } from './ShareRequirement'
import type { LowStockSharing } from './useLowStockSharing'

function displayTimestamp(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

export function StockDetails({
  selected,
  sharing,
  navigate,
}: {
  selected?: PurchasingStockPosition
  sharing: LowStockSharing
  navigate: (route: PurchasingRoute) => void
}) {
  return (
    <Panel title="Selected stock details">
      {selected ? (
        <>
          <DefinitionList
            items={[
              ['Product', selected.productName],
              ['SKU', selected.sku],
              ['Location', selected.warehouseName],
              ['Physical stock', selected.physicalQuantity + ' ' + selected.unit],
              ['Reorder level', selected.reorderLevel + ' ' + selected.unit],
              ['Updated', displayTimestamp(selected.updatedAtUtc)],
            ]}
          />
          <button onClick={() => navigate({ screen: 'P06', alertId: selected.sku })}>
            Compare quotations
          </button>
          <ShareRequirement position={selected} sharing={sharing} />
          {sharing.notice && (
            <p role="status" className="p-low-stock-notice">
              {sharing.notice}
            </p>
          )}
          {isWarehouseLowStock(selected) &&
            (selected.productId && selected.warehouseId ? (
              <button
                className="p01-primary"
                onClick={() =>
                  navigate({
                    screen: 'P04',
                    productId: selected.productId!,
                    warehouseId: selected.warehouseId!,
                  })
                }
              >
                Create purchase draft
              </button>
            ) : (
              <p>Link the SKU and warehouse to active catalog records before preparing a draft.</p>
            ))}
        </>
      ) : (
        <p>Select a stock position to see details.</p>
      )}
    </Panel>
  )
}
