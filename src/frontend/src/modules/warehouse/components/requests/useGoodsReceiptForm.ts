import { useState } from 'react'
import type { InboundPurchaseOrderApi } from '../../../../services/api/warehouseApiTypes'
import { useWarehouse } from '../../data/warehouseStore'
import type { PageNotice } from '../../types/warehouseTypes'
import {
  draftFromOrder,
  isValidGoodsReceipt,
  outstandingQuantity,
  type GoodsReceiptDraft,
} from './goodsReceiptRules'

/** The goods receipt window. Its draft stays when a save fails, so the user can try again. */
export function useGoodsReceiptForm(notify: (notice: PageNotice) => void) {
  const { products, replenishments, inboundPurchaseOrders, receiveInboundGoods, isRealMode } =
    useWarehouse()
  const [isOpen, setIsOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [draft, setDraft] = useState<GoodsReceiptDraft>(() => ({
    reference: '',
    supplierName: isRealMode ? '' : 'Araliya Agro Mills',
    sku: products[0]?.sku || (isRealMode ? '' : 'SKU-R25'),
    quantity: isRealMode ? '' : '50',
  }))

  const openReplenishments = replenishments.filter((item) => item.status !== 'Received')
  const order = inboundPurchaseOrders.find((item) => item.reference === draft.reference)
  const openLines = order?.lines.filter((line) => outstandingQuantity(line) > 0)
  const orderLine = openLines?.find((line) => line.productCode === draft.sku)
  const isValid = isValidGoodsReceipt(
    draft,
    order,
    openReplenishments.map((item) => item.id),
  )

  const change = (changes: Partial<GoodsReceiptDraft>) =>
    setDraft((current) => ({ ...current, ...changes }))

  const openForOrder = (selected: InboundPurchaseOrderApi) => {
    setDraft((current) => draftFromOrder(selected, current))
    setIsOpen(true)
  }

  const openEmpty = () => {
    change({
      reference: openReplenishments[0]?.id || (isRealMode ? '' : 'GRN-DIRECT'),
      sku: products[0]?.sku || (isRealMode ? '' : 'SKU-R25'),
      ...(isRealMode ? { supplierName: '', quantity: '' } : {}),
    })
    setIsOpen(true)
  }

  const changeReference = (reference: string) => {
    const selected = inboundPurchaseOrders.find((item) => item.reference === reference)
    if (selected) setDraft((current) => draftFromOrder(selected, current))
    // The supplier came from the previous order, so it no longer fits.
    else change({ reference, ...(order ? { supplierName: '' } : {}) })
  }

  const changeSku = (sku: string) => {
    const line = openLines?.find((item) => item.productCode === sku)
    change({ sku, ...(line ? { quantity: String(outstandingQuantity(line)) } : {}) })
  }

  const submit = async () => {
    if (submitting || (isRealMode && !isValid)) return
    const sku = draft.sku.trim()
    const quantity = Math.max(1, Number(draft.quantity) || 1)
    const product = products.find((item) => item.sku.toLowerCase() === sku.toLowerCase())
    const productName = orderLine?.productName || product?.name || sku
    setSubmitting(true)
    try {
      await receiveInboundGoods({
        linkedReference: draft.reference.trim(),
        supplierName: draft.supplierName.trim(),
        lines: [
          {
            sku: product?.sku || sku,
            productName,
            orderedQty: orderLine?.orderedQty ?? quantity,
            receivedQty: quantity,
          },
        ],
      })
      setIsOpen(false)
      notify({
        title: 'Inbound Stock Received (GRN)',
        desc: `Recorded receipt of ${quantity} units of ${productName}.`,
      })
    } catch {
      // The provider already shows the error. Keep the window and its draft open.
    } finally {
      setSubmitting(false)
    }
  }

  return {
    isOpen,
    draft,
    order,
    openLines,
    openReplenishments,
    quantityLimit: orderLine && outstandingQuantity(orderLine),
    canSubmit: !submitting && (!isRealMode || isValid),
    submitting,
    change,
    changeReference,
    changeSku,
    openForOrder,
    openEmpty,
    close: () => setIsOpen(false),
    submit,
  }
}
