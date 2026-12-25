import { useWarehouse } from '../data/warehouseStore'
import { WarehouseIcon } from './WarehouseIcons'

export function PageBreadcrumb() {
  const { isRealMode } = useWarehouse()
  return (
    <div className="wm-breadcrumb-bar">
      <span className="wm-breadcrumb-left">
        <WarehouseIcon name="inventory" size={14} />
        AUREVIX Central Warehouse
      </span>
      <span className="wm-breadcrumb-right">
        {isRealMode ? 'Warehouse operations' : 'Colombo, Sri Lanka'}
      </span>
    </div>
  )
}
