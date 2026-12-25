import type { ReactNode } from 'react'
import type { WarehouseProduct } from '../../types/warehouseStaffTypes'
import { DetailRow } from '../DetailRow'
import type { ProductCondition } from './ConditionReports'

/** The text of the confirmation window shown after an action on the Scan page. */
export type ScanFeedback = {
  title: string
  badgeText: string
  description: string
  summaryTitle: string
  details: ReactNode
  tone: 'green' | 'red' | 'amber'
}

function productRows(product: WarehouseProduct, stockLabel: string) {
  return (
    <>
      <DetailRow label="Product">{product.name}</DetailRow>
      <DetailRow label="SKU / Barcode">
        {product.sku} · {product.barcode}
      </DetailRow>
      <DetailRow label={stockLabel}>{product.stock} units</DetailRow>
      <DetailRow label="Storage Location">
        {product.zoneEmoji} {product.zone} / {product.bin}
      </DetailRow>
    </>
  )
}

export function identifiedFeedback(product: WarehouseProduct, isRealMode: boolean): ScanFeedback {
  return {
    title: 'Product identified successfully!',
    badgeText: 'PRODUCT VERIFIED',
    description: isRealMode
      ? `Matched ${product.name} in warehouse inventory.`
      : `Verified ${product.name} in Central Warehouse sample catalog.`,
    summaryTitle: 'PRODUCT SPECIFICATION',
    details: productRows(product, 'Current Stock'),
    tone: 'green',
  }
}

export function addedFeedback(product: WarehouseProduct, isRealMode: boolean): ScanFeedback {
  return {
    title: 'Product added to inventory!',
    badgeText: 'SCANNED PRODUCT SAVED',
    description: isRealMode
      ? `${product.name} is now recorded in PostgreSQL and visible on the Warehouse Inventory page.`
      : `${product.name} has been added to Warehouse Inventory.`,
    summaryTitle: 'NEW INVENTORY RECORD',
    details: productRows(product, 'Initial Stock'),
    tone: 'green',
  }
}

export function stockSavedFeedback(
  product: WarehouseProduct,
  quantity: number,
  destination: string,
  isRealMode: boolean,
): ScanFeedback {
  return {
    title: isRealMode ? 'Stock updated' : 'Stock received successfully!',
    badgeText: isRealMode ? 'STOCK UPDATE SAVED' : 'STOCK RECEIPT SAVED',
    description: isRealMode
      ? 'The recorded stock balance has been updated.'
      : 'The inbound receipt has been recorded for Central Warehouse. Verify the destination bin before putaway.',
    summaryTitle: isRealMode ? 'STOCK SUMMARY' : 'STOCK RECEIPT SUMMARY',
    details: (
      <>
        <DetailRow label="Product">{product.name}</DetailRow>
        <DetailRow label={isRealMode ? 'Stock balance' : 'Received Stock'}>
          {quantity} units
        </DetailRow>
        <DetailRow label="Batch Reference">{product.batch}</DetailRow>
        <DetailRow label="Destination Bin">{destination || product.bin || '—'}</DetailRow>
      </>
    ),
    tone: 'green',
  }
}

export function reportedFeedback(
  product: WarehouseProduct,
  condition: ProductCondition,
  caseId: string,
): ScanFeedback {
  return {
    title: `${condition} report sent!`,
    badgeText: `${condition.toUpperCase()} FLAGGED`,
    description:
      'The exception has been dispatched to the Warehouse Manager. Quarantine affected units in holding area.',
    summaryTitle: 'EXCEPTION DETAILS',
    details: (
      <>
        <DetailRow label="Case Reference">{caseId}</DetailRow>
        <DetailRow label="Item">{product.name}</DetailRow>
        <DetailRow label="Condition Flag">{condition}</DetailRow>
      </>
    ),
    tone: condition === 'Near Expiry' ? 'amber' : 'red',
  }
}
