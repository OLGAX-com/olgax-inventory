import { useCallback, useMemo, useRef, useState } from 'react'
import type { RealSession } from '../../../services/auth'
import type {
  Portal,
  SupplierOffer,
  SupplierOfferInput,
  SupplierOfferProduct,
} from '../types/portal'
import { SessionEnded, supplierErrorMessage, type SupplierApi } from './supplierApi'

/** Loads and saves the supplier's own product offers. A Purchasing Manager (buyer) has none. */
export function useSupplierOffers(
  api: SupplierApi,
  session: RealSession,
  buyer: boolean,
  onExpired: () => void,
) {
  // After a session change the old offers stay in state for a moment. The scope hides them.
  const scope = useMemo(() => ({ session, buyer }), [session, buyer])
  const [loadedScope, setLoadedScope] = useState<object | null>(null)
  const [products, setProducts] = useState<SupplierOfferProduct[]>([])
  const [offers, setOffers] = useState<SupplierOffer[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  const pending = useRef(false)

  const fail = useCallback(
    (reason: unknown) => {
      if (reason instanceof SessionEnded) onExpired()
      else setError(supplierErrorMessage(reason))
    },
    [onExpired],
  )

  const cancel = useCallback(() => {
    request.current?.abort()
    request.current = null
  }, [])

  const reload = useCallback(async () => {
    cancel()
    if (buyer) return
    const controller = new AbortController()
    request.current = controller
    setLoadedScope(scope)
    setProducts([])
    setOffers([])
    setLoading(true)
    setError('')
    try {
      const [loadedProducts, loadedOffers] = await Promise.all([
        api.loadOfferProducts(controller.signal),
        api.loadAllOffers(controller.signal),
      ])
      if (controller.signal.aborted) return
      setProducts(loadedProducts)
      setOffers(loadedOffers)
    } catch (reason) {
      if (!controller.signal.aborted) fail(reason)
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [api, buyer, cancel, fail, scope])

  const change = async (update: () => Promise<SupplierOffer>) => {
    if (buyer || pending.current) return false
    pending.current = true
    setError('')
    try {
      await update()
      await reload()
      return true
    } catch (reason) {
      fail(reason)
      return false
    } finally {
      pending.current = false
    }
  }

  const current = !buyer && loadedScope === scope
  const portalOffers: Pick<
    Portal,
    | 'offerProducts'
    | 'offers'
    | 'offersLoading'
    | 'offersError'
    | 'reloadOffers'
    | 'saveOffer'
    | 'withdrawOffer'
    | 'offerHistory'
  > = {
    offerProducts: current ? products : [],
    offers: current ? offers : [],
    offersLoading: !buyer && (!current || loading),
    offersError: current ? error : '',
    reloadOffers: () => void reload(),
    saveOffer: (input: SupplierOfferInput, offer?: SupplierOffer) =>
      change(() => api.saveOffer(input, offer)),
    withdrawOffer: (offer: SupplierOffer) => change(() => api.withdrawOffer(offer)),
    offerHistory: (id: string) => api.offerHistory(id),
  }
  return { portalOffers, reload, cancel }
}
