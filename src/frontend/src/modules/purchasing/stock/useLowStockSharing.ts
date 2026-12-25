import { useCallback, useEffect, useState } from 'react'
import type { RealStockPositionReader } from '../services/realStockPositionService'
import type { LowStockOpportunity, LowStockSupplierChoice } from '../types/domain'
import { checkSharedRequirement } from '../utils/lowStock'
import { saveThenRefresh } from '../utils/saveThenRefresh'

const listNotRefreshed = ' The list could not refresh. Reload the page to see the change.'

/**
 * Shares a shortage with one chosen supplier. `shortageProductId` is null when the selected stock
 * is not low. `showExpiredSession` returns true when it already showed the error.
 */
export function useLowStockSharing(
  service: RealStockPositionReader,
  shortageProductId: string | null,
  showExpiredSession: (error: unknown) => boolean,
) {
  const [opportunities, setOpportunities] = useState<LowStockOpportunity[]>([])
  const [supplierChoices, setSupplierChoices] = useState<{
    productId: string
    suppliers: LowStockSupplierChoice[]
  } | null>(null)
  const [requiredQuantity, setRequiredQuantity] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  // Use the loaded suppliers only while their product is still selected.
  const eligibleSuppliers =
    supplierChoices && supplierChoices.productId === shortageProductId
      ? supplierChoices.suppliers
      : []

  const showFailure = useCallback(
    (error: unknown, message: string) => {
      if (!showExpiredSession(error)) setNotice(message)
    },
    [showExpiredSession],
  )

  useEffect(() => {
    let active = true
    if (!service.getLowStockOpportunities)
      return () => {
        active = false
      }
    service
      .getLowStockOpportunities()
      .then((rows) => {
        if (active) setOpportunities(rows)
      })
      .catch((error: unknown) => {
        if (active)
          showFailure(
            error,
            'Shared requirements could not be loaded. Refresh the page to try again.',
          )
      })
    return () => {
      active = false
    }
  }, [service, showFailure])
  useEffect(() => {
    let active = true
    if (!shortageProductId || !service.getEligibleLowStockSuppliers)
      return () => {
        active = false
      }
    service
      .getEligibleLowStockSuppliers(shortageProductId)
      .then((suppliers) => {
        if (!active) return
        setSupplierChoices({ productId: shortageProductId, suppliers })
        setSupplierId(suppliers[0]?.supplierId ?? '')
      })
      .catch((error: unknown) => {
        if (active) showFailure(error, 'Eligible Suppliers could not be loaded for this SKU.')
      })
    return () => {
      active = false
    }
  }, [service, shortageProductId, showFailure])
  const refreshOpportunities = async () => {
    if (service.getLowStockOpportunities) setOpportunities(await service.getLowStockOpportunities())
  }
  const share = async () => {
    const request = checkSharedRequirement(shortageProductId, supplierId, requiredQuantity)
    const shareWithSupplier = service.shareLowStockOpportunity
    if (!request || !shareWithSupplier) {
      setNotice('Choose an eligible Supplier and enter the quantity you intend to share.')
      return
    }
    setBusy(true)
    try {
      const { refreshFailed } = await saveThenRefresh(
        () => shareWithSupplier(request),
        refreshOpportunities,
      )
      setRequiredQuantity('')
      setNotice(
        'The selected requirement is now visible to the chosen Supplier only.' +
          (refreshFailed ? listNotRefreshed : ''),
      )
    } catch (error) {
      showFailure(
        error,
        error instanceof Error
          ? error.message
          : 'The requirement could not be shared. Refresh the page and try again.',
      )
      // The first error is already on the screen, so a second one from the refresh is not shown.
      await refreshOpportunities().catch(() => undefined)
    } finally {
      setBusy(false)
    }
  }
  const withdraw = async (opportunity: LowStockOpportunity) => {
    const withdrawFromSupplier = service.withdrawLowStockOpportunity
    if (!withdrawFromSupplier) return
    setBusy(true)
    try {
      const { refreshFailed } = await saveThenRefresh(
        () => withdrawFromSupplier(opportunity.id),
        refreshOpportunities,
      )
      setNotice(
        'The requirement was withdrawn and is no longer available in the Supplier workspace.' +
          (refreshFailed ? listNotRefreshed : ''),
      )
    } catch (error) {
      showFailure(
        error,
        error instanceof Error
          ? error.message
          : 'The requirement could not be withdrawn. Refresh the page and try again.',
      )
    } finally {
      setBusy(false)
    }
  }

  const activeFor = (productId: string | null) =>
    productId
      ? opportunities.find((item) => item.productSkuId === productId && item.status === 'Active')
      : undefined

  return {
    activeFor,
    eligibleSuppliers,
    supplierId,
    setSupplierId,
    requiredQuantity,
    setRequiredQuantity,
    busy,
    notice,
    share,
    withdraw,
  }
}

export type LowStockSharing = ReturnType<typeof useLowStockSharing>
