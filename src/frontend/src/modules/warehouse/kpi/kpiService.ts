import type {
  KpiComputedMetric,
  KpiDashboardResponse,
  KpiDateFilter,
  KpiDefinition,
  KpiOperationalInputs,
  KpiReportType,
  KpiTrendPoint,
} from './kpiTypes'
import {
  computeKpiMetric,
  computeOverallScore,
  formatKpiValue,
  formatLkr,
  generateKpiAlerts,
} from './kpiCalculator'

const KPI_TARGETS_STORAGE_KEY = 'aurevix-warehouse-kpi-targets-v1'

export const defaultKpiDefinitions: KpiDefinition[] = [
  {
    id: 'kpi-01',
    code: 'inventory_accuracy',
    name: 'Inventory Accuracy',
    description: 'Accuracy of physical stock compared to system records.',
    category: 'Accuracy',
    unit: '%',
    direction: 'higher_is_better',
    formulaText: '(Accurately Counted Items / Total Counted Items) × 100',
    targetValue: 98.5,
    previousValue: 97.6,
    thresholds: { good: 96.0, warning: 93.0 },
    weight: 10,
    warehouseId: 'WH_001',
    active: true,
    staffRelevant: true,
    lastUpdated: '28 Nov 2026, 17:30',
  },
  {
    id: 'kpi-02',
    code: 'stock_availability',
    name: 'Stock Availability',
    description: 'Percentage of required active products available in the warehouse.',
    category: 'Availability',
    unit: '%',
    direction: 'higher_is_better',
    formulaText: '(Available Active SKUs / Required Active SKUs) × 100',
    targetValue: 96.0,
    previousValue: 94.2,
    thresholds: { good: 92.0, warning: 88.0 },
    weight: 9,
    warehouseId: 'WH_001',
    active: true,
    staffRelevant: true,
    lastUpdated: '28 Nov 2026, 17:30',
  },
  {
    id: 'kpi-03',
    code: 'inventory_turnover',
    name: 'Inventory Turnover Rate',
    description: 'How frequently inventory is issued/consumed and replenished.',
    category: 'Operations',
    unit: 'x',
    direction: 'higher_is_better',
    formulaText: 'Cost of Goods Sold / Average Inventory Value',
    targetValue: 6.5,
    previousValue: 6.1,
    thresholds: { good: 5.5, warning: 4.5 },
    weight: 6,
    warehouseId: 'WH_001',
    active: true,
    staffRelevant: false,
    lastUpdated: '28 Nov 2026, 17:30',
  },
  {
    id: 'kpi-04',
    code: 'stockout_rate',
    name: 'Stockout Rate',
    description: 'Percentage of demand lines unfulfilled due to zero available stock.',
    category: 'Availability',
    unit: '%',
    direction: 'lower_is_better',
    formulaText: '(Unfulfilled Demand Lines Due to Stockouts / Total Demand Lines) × 100',
    targetValue: 2.0,
    previousValue: 2.9,
    thresholds: { good: 3.5, warning: 5.5 },
    weight: 8,
    warehouseId: 'WH_001',
    active: true,
    staffRelevant: true,
    lastUpdated: '28 Nov 2026, 17:30',
  },
  {
    id: 'kpi-05',
    code: 'order_fulfillment',
    name: 'Order Fulfillment Rate',
    description: 'Percentage of branch replenishment orders successfully fulfilled.',
    category: 'Fulfillment',
    unit: '%',
    direction: 'higher_is_better',
    formulaText: '(Fully Fulfilled Orders / Total Eligible Orders) × 100',
    targetValue: 96.0,
    previousValue: 94.8,
    thresholds: { good: 92.0, warning: 87.0 },
    weight: 9,
    warehouseId: 'WH_001',
    active: true,
    staffRelevant: true,
    lastUpdated: '28 Nov 2026, 17:30',
  },
  {
    id: 'kpi-06',
    code: 'picking_accuracy',
    name: 'Order Picking Accuracy',
    description: 'Accuracy of picked order lines against branch requisition items.',
    category: 'Accuracy',
    unit: '%',
    direction: 'higher_is_better',
    formulaText: '(Correctly Picked Order Lines / Total Picked Order Lines) × 100',
    targetValue: 99.0,
    previousValue: 98.7,
    thresholds: { good: 97.5, warning: 95.0 },
    weight: 8,
    warehouseId: 'WH_001',
    active: true,
    staffRelevant: true,
    lastUpdated: '28 Nov 2026, 17:30',
  },
  {
    id: 'kpi-07',
    code: 'space_utilization',
    name: 'Warehouse Space Utilization',
    description: 'Percentage of occupied usable pallet & shelf storage capacity.',
    category: 'Operations',
    unit: '%',
    direction: 'higher_is_better',
    formulaText: '(Occupied Storage Capacity / Total Usable Storage Capacity) × 100',
    targetValue: 82.0,
    previousValue: 73.5,
    thresholds: { good: 72.0, warning: 60.0 },
    weight: 6,
    warehouseId: 'WH_001',
    active: true,
    staffRelevant: true,
    lastUpdated: '28 Nov 2026, 17:30',
  },
  {
    id: 'kpi-08',
    code: 'wastage_rate',
    name: 'Inventory Wastage Rate',
    description: 'Percentage of damaged, spoiled, or wasted inventory value.',
    category: 'Cost & Loss',
    unit: '%',
    direction: 'lower_is_better',
    formulaText: '(Wasted Inventory Value / Total Handled Inventory Value) × 100',
    targetValue: 1.0,
    previousValue: 1.55,
    thresholds: { good: 1.5, warning: 2.5 },
    weight: 7,
    warehouseId: 'WH_001',
    active: true,
    staffRelevant: true,
    lastUpdated: '28 Nov 2026, 17:30',
  },
  {
    id: 'kpi-09',
    code: 'shrinkage_rate',
    name: 'Stock Shrinkage Rate',
    description: 'Inventory losses caused by unexplained discrepancies or damage.',
    category: 'Cost & Loss',
    unit: '%',
    direction: 'lower_is_better',
    formulaText: '(Unexplained Inventory Loss Value / Expected Inventory Value) × 100',
    targetValue: 0.6,
    previousValue: 0.82,
    thresholds: { good: 0.9, warning: 1.5 },
    weight: 6,
    warehouseId: 'WH_001',
    active: true,
    staffRelevant: true,
    lastUpdated: '28 Nov 2026, 17:30',
  },
  {
    id: 'kpi-10',
    code: 'receiving_accuracy',
    name: 'Receiving Accuracy',
    description: 'Accuracy of inbound goods received against supplier purchase orders.',
    category: 'Accuracy',
    unit: '%',
    direction: 'higher_is_better',
    formulaText: '(Accurately Received PO Lines / Total Received PO Lines) × 100',
    targetValue: 98.0,
    previousValue: 96.4,
    thresholds: { good: 95.5, warning: 92.0 },
    weight: 6,
    warehouseId: 'WH_001',
    active: true,
    staffRelevant: true,
    lastUpdated: '28 Nov 2026, 17:30',
  },
  {
    id: 'kpi-11',
    code: 'ontime_dispatch',
    name: 'On-Time Dispatch Rate',
    description: 'Percentage of branch replenishment dispatches leaving on schedule.',
    category: 'Fulfillment',
    unit: '%',
    direction: 'higher_is_better',
    formulaText: '(On-Time Dispatches / Total Due Dispatches) × 100',
    targetValue: 95.0,
    previousValue: 91.5,
    thresholds: { good: 90.0, warning: 84.0 },
    weight: 7,
    warehouseId: 'WH_001',
    active: true,
    staffRelevant: true,
    lastUpdated: '28 Nov 2026, 17:30',
  },
  {
    id: 'kpi-12',
    code: 'supplier_ontime',
    name: 'Supplier On-Time Delivery Rate',
    description: 'Percentage of supplier inbound deliveries arriving on schedule.',
    category: 'Fulfillment',
    unit: '%',
    direction: 'higher_is_better',
    formulaText: '(On-Time Supplier Deliveries / Total Supplier Deliveries) × 100',
    targetValue: 92.0,
    previousValue: 88.0,
    thresholds: { good: 86.0, warning: 78.0 },
    weight: 5,
    warehouseId: 'WH_001',
    active: true,
    staffRelevant: false,
    lastUpdated: '28 Nov 2026, 17:30',
  },
  {
    id: 'kpi-13',
    code: 'dead_stock',
    name: 'Dead Stock Percentage',
    description: 'Percentage of inventory without movement for 90+ days.',
    category: 'Cost & Loss',
    unit: '%',
    direction: 'lower_is_better',
    formulaText: '(Dead Stock Value / Total Inventory Value) × 100',
    targetValue: 2.5,
    previousValue: 3.4,
    thresholds: { good: 3.8, warning: 5.5 },
    weight: 4,
    warehouseId: 'WH_001',
    active: true,
    staffRelevant: false,
    lastUpdated: '28 Nov 2026, 17:30',
  },
  {
    id: 'kpi-14',
    code: 'warehouse_productivity',
    name: 'Warehouse Productivity',
    description: 'Average branch/inbound orders processed per warehouse labor hour.',
    category: 'Operations',
    unit: 'orders/hr',
    direction: 'higher_is_better',
    formulaText: 'Total Processed Orders / Total Labor Hours',
    targetValue: 18.0,
    previousValue: 16.4,
    thresholds: { good: 15.5, warning: 12.5 },
    weight: 5,
    warehouseId: 'WH_001',
    active: true,
    staffRelevant: true,
    lastUpdated: '28 Nov 2026, 17:30',
  },
  {
    id: 'kpi-15',
    code: 'order_processing_time',
    name: 'Order Processing Time',
    description: 'Average cycle time from branch order receipt to dispatch readiness.',
    category: 'Operations',
    unit: 'hrs',
    direction: 'lower_is_better',
    formulaText: 'Total Processing Hours / Total Processed Orders',
    targetValue: 1.5,
    previousValue: 1.85,
    thresholds: { good: 2.0, warning: 2.8 },
    weight: 4,
    warehouseId: 'WH_001',
    active: true,
    staffRelevant: true,
    lastUpdated: '28 Nov 2026, 17:30',
  },
  {
    id: 'kpi-16',
    code: 'expiry_rate',
    name: 'Inventory Expiry Rate',
    description: 'Percentage of handled perishable inventory lost due to expiration.',
    category: 'Cost & Loss',
    unit: '%',
    direction: 'lower_is_better',
    formulaText: '(Expired Inventory Value / Total Handled Inventory Value) × 100',
    targetValue: 0.8,
    previousValue: 1.2,
    thresholds: { good: 1.2, warning: 2.0 },
    weight: 5,
    warehouseId: 'WH_001',
    active: true,
    staffRelevant: true,
    lastUpdated: '28 Nov 2026, 17:30',
  },
]

export function loadSavedKpiDefinitions(): KpiDefinition[] {
  try {
    const raw = window.localStorage.getItem(KPI_TARGETS_STORAGE_KEY)
    if (!raw) return defaultKpiDefinitions
    const parsed = JSON.parse(raw) as KpiDefinition[]
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : defaultKpiDefinitions
  } catch {
    return defaultKpiDefinitions
  }
}

export function saveKpiDefinitions(defs: KpiDefinition[]): void {
  try {
    window.localStorage.setItem(KPI_TARGETS_STORAGE_KEY, JSON.stringify(defs))
  } catch {
    // optional browser storage
  }
}

export function buildTrendSeries(filter: KpiDateFilter): KpiTrendPoint[] {
  const labelsByPreset: Record<KpiDateFilter['preset'], string[]> = {
    daily: ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00'],
    weekly: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    monthly: ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4'],
    quarterly: ['Month 1', 'Month 2', 'Month 3'],
    yearly: ['Q1', 'Q2', 'Q3', 'Q4'],
    custom: ['Period 1', 'Period 2', 'Period 3', 'Period 4', 'Period 5'],
  }

  const labels = labelsByPreset[filter.preset]
  const factor = filter.warehouseId === 'WH_002' ? 0.96 : 1

  return labels.map((label, idx) => {
    const wave = (idx % 3) - 1
    return {
      label,
      overallScore: Math.min(99, Math.round((89 + idx * 1.4 + wave * 1.1) * factor * 10) / 10),
      targetScore: 92,
      inventoryAccuracy: Math.min(99.8, Math.round((97.4 + idx * 0.25) * 10) / 10),
      orderFulfillment: Math.min(99, Math.round((93.5 + idx * 0.55) * 10) / 10),
      pickingAccuracy: Math.min(99.7, Math.round((98.4 + idx * 0.15) * 10) / 10),
      productivity: Math.round((15.8 + idx * 0.45) * 10) / 10,
      receivedUnits: Math.round((1650 + idx * 130 + wave * 90) * factor),
      dispatchedUnits: Math.round((1480 + idx * 115 - wave * 65) * factor),
      wastageLkr: Math.max(12000, Math.round(44000 - idx * 3200 + wave * 2500)),
      expiredLkr: Math.max(8000, Math.round(29000 - idx * 2100)),
      supplierOnTime: Math.min(98, Math.round(86 + idx * 1.1)),
      spaceUtilization: Math.min(94, Math.round(73 + idx * 1.6)),
    }
  })
}

export function buildDemoDashboard(
  definitions: KpiDefinition[],
  inputs: KpiOperationalInputs,
  filter: KpiDateFilter,
  nearExpiryBatchCount: number,
): KpiDashboardResponse {
  // Apply subtle deterministic period adjustments so date filter changes visibly recalculate
  const periodAdjust =
    filter.preset === 'daily'
      ? 1.0
      : filter.preset === 'weekly'
        ? 0.992
        : filter.preset === 'monthly'
          ? 0.985
          : filter.preset === 'quarterly'
            ? 0.978
            : filter.preset === 'yearly'
              ? 0.97
              : 0.99

  const scopedInputs: KpiOperationalInputs = {
    ...inputs,
    accuratelyCountedItems: Math.round(inputs.accuratelyCountedItems * periodAdjust),
    fullyFulfilledOrders: Math.round(inputs.fullyFulfilledOrders * periodAdjust),
    onTimeDispatches: Math.round(inputs.onTimeDispatches * periodAdjust),
    totalProcessedOrders: Math.round(
      inputs.totalProcessedOrders * (filter.preset === 'daily' ? 1 : 1.04),
    ),
  }

  const scopedDefs = definitions.filter(
    (d) => filter.warehouseId === 'ALL' || d.warehouseId === filter.warehouseId,
  )

  const metrics: KpiComputedMetric[] = scopedDefs.map((def) => computeKpiMetric(def, scopedInputs))
  const overallScore = computeOverallScore(metrics)
  const alerts = generateKpiAlerts(metrics, overallScore, nearExpiryBatchCount)
  const trends = buildTrendSeries(filter)

  return {
    mode: 'demo',
    dataSourceAvailable: true,
    missingSources: [],
    warehouseName:
      filter.warehouseId === 'WH_002'
        ? 'Central Cold-Chain Wing (WH_002)'
        : 'Central Warehouse (WH_001)',
    warehouseId: filter.warehouseId,
    generatedAt: new Date().toLocaleString(),
    metrics,
    overallScore,
    alerts,
    trends,
  }
}

export async function fetchRealKpiDashboard(
  token: string,
  filter: KpiDateFilter,
  onExpired?: () => void,
): Promise<KpiDashboardResponse> {
  if (!token) throw new Error('Sign in to load warehouse KPIs.')
  const params = new URLSearchParams({
    preset: filter.preset,
    warehouseId: filter.warehouseId,
  })
  if (filter.customFrom) params.set('from', filter.customFrom)
  if (filter.customTo) params.set('to', filter.customTo)

  const res = await fetch(`/api/warehouse/kpi/dashboard?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (res.status === 401) onExpired?.()
  if (!res.ok) {
    throw new Error(`Warehouse KPI API responded with status ${res.status}.`)
  }
  return (await res.json()) as KpiDashboardResponse
}

export function exportKpiReportCsv(
  reportType: KpiReportType,
  metrics: KpiComputedMetric[],
  trends: KpiTrendPoint[],
  inputs: KpiOperationalInputs | undefined,
  warehouseLabel: string,
): void {
  const rows: string[][] = []
  rows.push([
    'AUREVIX Warehouse KPI Report',
    reportType.replaceAll('_', ' ').toUpperCase(),
    warehouseLabel,
  ])
  rows.push(['Generated At', new Date().toISOString(), ''])
  rows.push([])

  if (reportType === 'stock_movement') {
    rows.push(['Period', 'Received Units', 'Dispatched Units', 'Space Utilization %'])
    trends.forEach((t) =>
      rows.push([
        t.label,
        String(t.receivedUnits),
        String(t.dispatchedUnits),
        `${t.spaceUtilization}%`,
      ]),
    )
  } else if (reportType === 'wastage_and_shrinkage') {
    rows.push(['Period', 'Wastage Value (LKR)', 'Expired Value (LKR)', 'Handled Value (LKR)'])
    trends.forEach((t) =>
      rows.push([
        t.label,
        formatLkr(t.wastageLkr),
        formatLkr(t.expiredLkr),
        inputs ? formatLkr(inputs.totalHandledInventoryValueLkr) : '—',
      ]),
    )
  } else {
    const filtered =
      reportType === 'inventory_accuracy'
        ? metrics.filter((m) => m.definition.category === 'Accuracy')
        : reportType === 'warehouse_productivity'
          ? metrics.filter(
              (m) =>
                m.definition.code === 'warehouse_productivity' ||
                m.definition.code === 'order_processing_time',
            )
          : reportType === 'supplier_delivery_performance'
            ? metrics.filter(
                (m) =>
                  m.definition.code === 'supplier_ontime' ||
                  m.definition.code === 'receiving_accuracy',
              )
            : reportType === 'order_fulfillment'
              ? metrics.filter((m) => m.definition.category === 'Fulfillment')
              : reportType === 'warehouse_capacity_utilization'
                ? metrics.filter(
                    (m) =>
                      m.definition.code === 'space_utilization' ||
                      m.definition.code === 'dead_stock',
                  )
                : metrics

    rows.push([
      'KPI Name',
      'Category',
      'Current',
      'Target',
      'Achievement %',
      'Previous',
      'Status',
      'Formula',
    ])
    filtered.forEach((m) => {
      rows.push([
        m.definition.name,
        m.definition.category,
        formatKpiValue(m.currentValue, m.definition.unit),
        formatKpiValue(m.definition.targetValue, m.definition.unit),
        m.achievementPct === null ? '—' : `${m.achievementPct.toFixed(1)}%`,
        formatKpiValue(m.definition.previousValue, m.definition.unit),
        m.statusLabel,
        m.definition.formulaText,
      ])
    })
  }

  const csvContent = rows
    .map((r) =>
      r
        .map(
          (cell) =>
            `"${String(cell)
              .replace(/^(\s*[=+\-@])/, "'$1")
              .replaceAll('"', '""')}"`,
        )
        .join(','),
    )
    .join('\n')

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `aurevix-${reportType}-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function exportKpiReportPdf(
  reportType: KpiReportType,
  metrics: KpiComputedMetric[],
  overallScore: number | null,
  warehouseLabel: string,
): boolean {
  const win = window.open('', '_blank', 'width=960,height=720')
  if (!win) return false

  const escape = (value: string) =>
    value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const rowsHtml = metrics
    .map(
      (m) => `
      <tr>
        <td><strong>${escape(m.definition.name)}</strong><br/><small>${escape(m.definition.formulaText)}</small></td>
        <td>${escape(m.definition.category)}</td>
        <td>${escape(formatKpiValue(m.currentValue, m.definition.unit))}</td>
        <td>${escape(formatKpiValue(m.definition.targetValue, m.definition.unit))}</td>
        <td>${m.achievementPct === null ? '—' : `${m.achievementPct.toFixed(1)}%`}</td>
        <td>${escape(m.statusLabel)}</td>
      </tr>`,
    )
    .join('')

  win.document.write(`<!doctype html>
<html>
<head>
  <title>AUREVIX Warehouse KPI Report</title>
  <style>
    body { font-family: Inter, Arial, sans-serif; padding: 28px; color: #0f172a; }
    h1 { margin: 0 0 6px; font-size: 22px; }
    p { margin: 0 0 18px; color: #475569; font-size: 13px; }
    .score { display: inline-block; padding: 6px 12px; background: #eff6ff; color: #2563eb; border-radius: 8px; font-weight: 700; margin-bottom: 18px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; font-weight: 700; }
    small { color: #64748b; }
  </style>
</head>
<body>
  <h1>AUREVIX — ${reportType.replaceAll('_', ' ').toUpperCase()}</h1>
  <p>${escape(warehouseLabel)} · Generated ${new Date().toLocaleString()}</p>
  <div class="score">Overall Warehouse Score: ${overallScore === null ? 'N/A' : `${overallScore.toFixed(1)}%`}</div>
  <table>
    <thead>
      <tr><th>KPI / Formula</th><th>Category</th><th>Current</th><th>Target</th><th>Achievement</th><th>Status</th></tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`)
  win.document.close()
  win.focus()
  win.print()
  return true
}
