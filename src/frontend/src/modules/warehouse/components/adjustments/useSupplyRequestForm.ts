import type { Dispatch, FormEvent } from 'react'
import { useState } from 'react'
import type { SupplyAdjustmentRequestApi } from '../../../../services/api/warehouseApiTypes'
import type { PageNotice, WarehouseProduct } from '../../types/warehouseTypes'

/** Sample requests shown in Demo mode. */
const sampleRequests = [
  {
    id: 'SUP-2026-014',
    product: 'White Sugar 1kg · SKU-SUG',
    current: '200 units',
    requested: '250 units',
    status: 'Pending Review',
  },
  {
    id: 'SUP-2026-012',
    product: 'Zesta Tea 200g · SKU-TEA',
    current: '150 units',
    requested: '120 units',
    status: 'Approved / Scheduled',
  },
  {
    id: 'SUP-2026-009',
    product: 'Wheat Flour 1kg · SKU-FLR',
    current: '120 units',
    requested: '150 units',
    status: 'Rejected',
  },
]

/** Form that asks Purchasing to change a regular supply quantity. */
export function useSupplyRequestForm({
  products,
  isRealMode,
  supplyAdjustments,
  createSupplyAdjustment,
  setConfirmNotice,
}: {
  products: WarehouseProduct[]
  isRealMode: boolean
  supplyAdjustments: SupplyAdjustmentRequestApi[]
  createSupplyAdjustment: (payload: {
    product: string
    currentQty?: string
    requestedQty: string
    deliveryFrequency?: string
    effectiveDate?: string
    reason: string
  }) => Promise<void>
  setConfirmNotice: Dispatch<PageNotice | null>
}) {
  const [sku, setSku] = useState(products[2]?.sku || products[0]?.sku || '')
  const [quantity, setQuantity] = useState(isRealMode ? '' : '250')
  const [frequency, setFrequency] = useState('Weekly')
  const [effectiveDate, setEffectiveDate] = useState(isRealMode ? '' : '01 Jul 2026')
  const [reason, setReason] = useState(
    isRealMode ? '' : 'Higher demand in summer replenishment cycle',
  )
  const [demoRequests, setDemoRequests] = useState(sampleRequests)
  const [saving, setSaving] = useState(false)
  const requests = isRealMode ? supplyAdjustments : demoRequests

  const product =
    products.find((item) => item.sku === sku) ?? (isRealMode ? undefined : products[0])
  const isValid =
    product !== undefined &&
    reason.trim() !== '' &&
    Number.isInteger(Number(quantity)) &&
    Number(quantity) >= 1

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const summary = `${product?.name || sku} · ${product?.sku || sku}`
    if (!isRealMode) {
      const id = `SUP-2026-0${15 + demoRequests.length}`
      setDemoRequests((current) => [
        {
          id,
          product: summary,
          current: '200 units',
          requested: `${quantity} units`,
          status: 'Pending Review',
        },
        ...current,
      ])
      setConfirmNotice({
        title: 'Supply Adjustment Recorded',
        desc: `Submitted recurring ${frequency.toLowerCase()} supply request (${id}) for review.`,
      })
      return
    }

    if (!product || !isValid || saving) return
    setSaving(true)
    try {
      await createSupplyAdjustment({
        product: summary,
        currentQty: `${product.stock} units`,
        requestedQty: `${quantity} units`,
        deliveryFrequency: frequency,
        effectiveDate,
        reason,
      })
      setConfirmNotice({
        title: 'Supply Adjustment Recorded',
        desc: `Submitted recurring ${frequency.toLowerCase()} supply request for ${summary} for review.`,
      })
    } catch {
      // The provider already shows the error. Keep the form so the user can try again.
    } finally {
      setSaving(false)
    }
  }

  return {
    sku,
    setSku,
    quantity,
    setQuantity,
    frequency,
    setFrequency,
    effectiveDate,
    setEffectiveDate,
    reason,
    setReason,
    requests,
    saving,
    submit,
  }
}
