import type { WarehouseReportsApi } from '../../../../services/api/warehouseApiTypes'

export type ReportFigures = Record<
  | 'totalUnits'
  | 'inventoryValue'
  | 'lowStock'
  | 'urgentLowStock'
  | 'expiredUnits'
  | 'expiredBatches'
  | 'fulfillment'
  | 'movementChange'
  | 'exceptionExposure',
  string
>

export const demoReportFigures: ReportFigures = {
  totalUnits: '42,860',
  inventoryValue: 'LKR 18.65M',
  lowStock: '26 SKUs',
  urgentLowStock: '8 need urgent review',
  expiredUnits: '32 units',
  expiredBatches: '4 affected batches',
  fulfillment: '96.8%',
  movementChange: '+12.6%',
  exceptionExposure: 'LKR 48,600',
}

function shortLkr(amount: number) {
  return amount >= 1_000_000
    ? `LKR ${(amount / 1_000_000).toFixed(2)}M`
    : `LKR ${amount.toLocaleString()}`
}

/** Turns the report numbers from the API into the text shown on the cards and in the PDF. */
export function reportFigures(report: WarehouseReportsApi): ReportFigures {
  const change = report.stockMovementDeltaPct
  return {
    totalUnits: report.totalStockUnits.toLocaleString(),
    inventoryValue: shortLkr(report.inventoryValueLkr),
    lowStock: `${report.lowStockCount} SKUs`,
    urgentLowStock: `${report.urgentLowStockCount} need urgent review`,
    expiredUnits: `${report.expiredUnits} units`,
    expiredBatches: `${report.affectedExpiredBatches} affected batches`,
    fulfillment: `${report.branchFulfillmentPct.toFixed(1)}%`,
    movementChange: `${change >= 0 ? '+' : ''}${change.toFixed(1)}%`,
    exceptionExposure: `LKR ${report.exceptionExposureLkr.toLocaleString()}`,
  }
}
