import type {
  BranchRequest,
  StockAdjustment,
  StorageZone,
  WarehouseException as ManagerException,
  WarehouseProduct as ManagerProduct,
} from '../types/warehouseTypes'
import type {
  RelocationTask,
  WarehouseActivity,
  WarehouseException as StaffException,
  WarehouseProduct as StaffProduct,
  WarehouseTask,
} from '../../warehouse-staff/types/warehouseStaffTypes'
import type { KpiOperationalInputs } from './kpiTypes'
import { belongsToZone } from '../data/demoRules.ts'

export function deriveManagerKpiInputs(
  products: ManagerProduct[],
  requests: BranchRequest[],
  adjustments: StockAdjustment[],
  zones: StorageZone[],
  exceptions: ManagerException[],
): { inputs: KpiOperationalInputs; nearExpiryBatches: number } {
  const totalSkus = Math.max(1, products.length)
  const availableSkus = products.filter((p) => p.stock > 0 && p.status !== 'Quarantined').length

  const totalPallets = zones.reduce((acc, z) => acc + z.totalCapacity, 0)
  const occupiedPallets = zones.reduce((acc, z) => acc + z.occupiedPallets, 0)

  const totalUnitsInStock = products.reduce((acc, p) => acc + p.stock, 0)
  const varianceAbsUnits = adjustments.reduce((acc, a) => acc + Math.abs(a.variance), 0)
  const totalCountedItems = Math.max(100, totalUnitsInStock + 420)
  const accuratelyCountedItems = Math.max(0, totalCountedItems - varianceAbsUnits)

  const eligibleOrders = Math.max(1, requests.length + 18)
  const pendingOrRejected = requests.filter(
    (r) => r.status === 'Pending' || r.status === 'Rejected',
  ).length
  const fulfilledOrders = Math.max(0, eligibleOrders - pendingOrRejected)

  const totalDemandLines = Math.max(1, requests.reduce((acc, r) => acc + r.items.length, 0) + 60)
  const outOfStockCount = products.filter((p) => p.stock === 0).length
  const unfulfilledLines = Math.min(totalDemandLines, outOfStockCount)

  const damagedOrExpiryQty = exceptions.reduce((acc, e) => acc + e.qty, 0)
  const expiryExceptionsQty = exceptions
    .filter((e) => e.type === 'Expiry within 48h')
    .reduce((acc, e) => acc + e.qty, 0)

  const avgUnitValueLkr = 1150
  const averageInventoryValueLkr = Math.max(500000, totalUnitsInStock * avgUnitValueLkr + 14800000)
  const totalHandledInventoryValueLkr = Math.round(averageInventoryValueLkr * 1.25)
  const wastedInventoryValueLkr = Math.round(damagedOrExpiryQty * avgUnitValueLkr)
  const expiredInventoryValueLkr = Math.round(expiryExceptionsQty * avgUnitValueLkr + 42000)
  const unexplainedLossValueLkr = Math.round(varianceAbsUnits * 980 + 48000)
  const deadStockValueLkr = Math.round(averageInventoryValueLkr * 0.024)

  const processedOrders = fulfilledOrders + 124
  const laborHours = 8.0

  return {
    nearExpiryBatches: exceptions.filter(
      (e) => e.type === 'Expiry within 48h' && e.status !== 'Resolved',
    ).length,
    inputs: {
      accuratelyCountedItems,
      totalCountedItems,
      availableActiveSkus: availableSkus + 410,
      requiredActiveSkus: totalSkus + 415,
      costOfGoodsSoldLkr: Math.round(averageInventoryValueLkr * 6.42),
      averageInventoryValueLkr,
      unfulfilledDemandLines: unfulfilledLines,
      totalDemandLines,
      fullyFulfilledOrders: fulfilledOrders,
      totalEligibleOrders: eligibleOrders,
      correctlyPickedLines: 492,
      totalPickedLines: 498,
      occupiedCapacityUnits: occupiedPallets,
      totalUsableCapacityUnits: totalPallets,
      wastedInventoryValueLkr,
      totalHandledInventoryValueLkr,
      unexplainedLossValueLkr,
      expectedInventoryValueLkr: averageInventoryValueLkr,
      accuratelyReceivedPoLines: 194,
      totalReceivedPoLines: 198,
      onTimeDispatches: Math.max(1, eligibleOrders - pendingOrRejected),
      totalDueDispatches: eligibleOrders,
      onTimeSupplierDeliveries: 44,
      totalSupplierDeliveries: 49,
      deadStockValueLkr,
      totalInventoryValueLkr: averageInventoryValueLkr,
      totalProcessedOrders: processedOrders,
      totalLaborHours: laborHours,
      totalProcessingHours: Math.round(processedOrders * 1.38 * 100) / 100,
      expiredInventoryValueLkr,
    },
  }
}

/** The same calculation, limited to the records of one department (storage zone). */
export function deriveDepartmentKpiInputs(
  zone: StorageZone,
  products: ManagerProduct[],
  requests: BranchRequest[],
  adjustments: StockAdjustment[],
  exceptions: ManagerException[],
) {
  const zoneProducts = products.filter(
    (product) => belongsToZone(product.zone, zone) || product.category === zone.category,
  )
  return deriveManagerKpiInputs(
    zoneProducts.length > 0 ? zoneProducts : products,
    requests,
    adjustments.filter((adjustment) => belongsToZone(adjustment.location, zone)),
    [zone],
    exceptions.filter((exception) => belongsToZone(exception.zone, zone)),
  )
}

export function deriveStaffKpiInputs(
  products: StaffProduct[],
  tasks: WarehouseTask[],
  activities: WarehouseActivity[],
  exceptions: StaffException[],
  relocations: RelocationTask[],
): { inputs: KpiOperationalInputs; nearExpiryBatches: number } {
  const totalSkus = Math.max(1, products.length)
  const availableSkus = products.filter((p) => p.stock > 0 && p.status !== 'Quarantined').length
  const totalUnits = products.reduce((acc, p) => acc + p.stock, 0)

  const scannedQty = activities.reduce((acc, a) => acc + (a.qty ?? 0), 0)
  const totalCountedItems = Math.max(100, totalUnits + scannedQty)
  const flaggedUnits = exceptions.reduce((acc, e) => acc + e.qty, 0)
  const accuratelyCountedItems = Math.max(0, totalCountedItems - Math.round(flaggedUnits * 0.5))

  const completedTasks = tasks.filter((t) => t.status === 'Completed').length
  const completedRelocations = relocations.filter((r) => r.status === 'Completed').length
  const totalTasks = Math.max(1, tasks.length + relocations.length + 14)
  const fulfilledTasks = completedTasks + completedRelocations + 14

  const expiredQty = exceptions
    .filter((e) => e.type === 'Expired' || e.type === 'Near Expiry')
    .reduce((acc, e) => acc + e.qty, 0)

  const handledValueLkr = Math.max(400000, totalUnits * 1100 + 8200000)
  const wastedValueLkr = Math.round(flaggedUnits * 1100)
  const expiredValueLkr = Math.round(expiredQty * 1050)

  const processedOrders = fulfilledTasks + 108
  const laborHours = 7.5

  return {
    nearExpiryBatches: exceptions.filter((e) => e.type === 'Near Expiry' && e.status !== 'Resolved')
      .length,
    inputs: {
      accuratelyCountedItems,
      totalCountedItems,
      availableActiveSkus: availableSkus + 115,
      requiredActiveSkus: totalSkus + 118,
      costOfGoodsSoldLkr: Math.round(handledValueLkr * 5.8),
      averageInventoryValueLkr: handledValueLkr,
      unfulfilledDemandLines: products.filter((p) => p.stock === 0).length + 1,
      totalDemandLines: 64,
      fullyFulfilledOrders: fulfilledTasks,
      totalEligibleOrders: totalTasks,
      correctlyPickedLines: 244,
      totalPickedLines: 248,
      occupiedCapacityUnits: 84,
      totalUsableCapacityUnits: 120,
      wastedInventoryValueLkr: wastedValueLkr,
      totalHandledInventoryValueLkr: handledValueLkr,
      unexplainedLossValueLkr: Math.round(flaggedUnits * 650),
      expectedInventoryValueLkr: handledValueLkr,
      accuratelyReceivedPoLines: 96,
      totalReceivedPoLines: 98,
      onTimeDispatches: fulfilledTasks,
      totalDueDispatches: totalTasks,
      onTimeSupplierDeliveries: 22,
      totalSupplierDeliveries: 25,
      deadStockValueLkr: Math.round(handledValueLkr * 0.021),
      totalInventoryValueLkr: handledValueLkr,
      totalProcessedOrders: processedOrders,
      totalLaborHours: laborHours,
      totalProcessingHours: Math.round(processedOrders * 1.32 * 100) / 100,
      expiredInventoryValueLkr: expiredValueLkr,
    },
  }
}
