import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { RealSession } from '../../../services/auth'
import type {
  Portal,
  SupplierOffer,
  SupplierOfferProduct,
  SupplierOfferRevision,
  Workspace,
} from '../types/portal'
import { SessionEnded, supplierApi } from './supplierApi'

export function useSupplier(
  session: RealSession,
  buyer: boolean,
  onExpired: () => void,
  onPasswordChanged?: () => void,
) {
  const api = useMemo(() => supplierApi(session, buyer), [session, buyer])
  const offerScope = useMemo(() => ({ session, buyer }), [session, buyer])
  const [data, setData] = useState<Workspace | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [offerProducts, setOfferProducts] = useState<SupplierOfferProduct[]>([])
  const [offers, setOffers] = useState<SupplierOffer[]>([])
  const [offersLoading, setOffersLoading] = useState(true)
  const [offersError, setOffersError] = useState('')
  const [offersScope, setOffersScope] = useState<object | null>(null)
  const offerRequest = useRef<AbortController | null>(null)
  const offerPending = useRef(false)
  const offersSequence = useRef(0)
  const pending = useRef(false)
  const sequence = useRef(0)
  const failure = useCallback(
    (reason: unknown) => {
      if (reason instanceof SessionEnded) onExpired()
      else
        setError(
          reason instanceof Error && !(reason instanceof TypeError)
            ? reason.message
            : 'Cannot reach the server. Please retry.',
        )
    },
    [onExpired],
  )
  const reload = useCallback(
    async (signal?: AbortSignal) => {
      const token = ++sequence.current
      try {
        const result = await api.load(signal)
        if (sequence.current === token && !signal?.aborted) {
          setData(result)
          setError('')
        }
      } catch (reason) {
        if (sequence.current === token && !signal?.aborted) failure(reason)
      }
    },
    [api, failure],
  )
  const reloadOffers = useCallback(async () => {
    const token = ++offersSequence.current
    offerRequest.current?.abort()
    offerRequest.current = null
    if (buyer) {
      setOffersScope((current) => (current === null ? current : null))
      setOfferProducts((current) => (current.length ? [] : current))
      setOffers((current) => (current.length ? [] : current))
      setOffersLoading((current) => (current ? false : current))
      setOffersError((current) => (current ? '' : current))
      return
    }
    setOffersScope(offerScope)
    setOfferProducts([])
    setOffers([])
    setOffersLoading(true)
    setOffersError('')
    const controller = new AbortController()
    offerRequest.current = controller
    try {
      const [products, allOffers] = await Promise.all([
        api.loadOfferProducts(controller.signal),
        api.loadAllOffers(controller.signal),
      ])
      if (offersSequence.current !== token) return
      setOfferProducts(products)
      setOffers(allOffers)
    } catch (reason) {
      if (offersSequence.current !== token) return
      if (reason instanceof SessionEnded) onExpired()
      else
        setOffersError(
          reason instanceof Error
            ? reason.message
            : 'Supplier offers could not be loaded. Please retry.',
        )
    } finally {
      if (offerRequest.current === controller) offerRequest.current = null
      if (offersSequence.current === token) setOffersLoading(false)
    }
  }, [api, buyer, offerScope, onExpired])
  useEffect(() => {
    const ctrl = new AbortController()
    const offerSequenceRef = offersSequence
    let active = true
    queueMicrotask(() => {
      if (!ctrl.signal.aborted) void reload(ctrl.signal)
    })
    queueMicrotask(() => {
      if (active) void reloadOffers()
    })
    const refresh = () => {
      if (!document.hidden && !pending.current) void reload(ctrl.signal)
    }
    const timer = window.setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    return () => {
      active = false
      ctrl.abort()
      ++offerSequenceRef.current
      offerRequest.current?.abort()
      offerRequest.current = null
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [reload, reloadOffers])

  const saveOffer = async (
    input: {
      productSkuId: string
      unitPrice: number
      availableQuantity: number | null
      validUntilUtc: string | null
    },
    offer?: SupplierOffer,
  ) => {
    if (buyer) return false
    if (offerPending.current) return false
    offerPending.current = true
    setOffersError('')
    try {
      await api.saveOffer(input, offer)
      await reloadOffers()
      return true
    } catch (reason) {
      if (reason instanceof SessionEnded) onExpired()
      else
        setOffersError(
          reason instanceof Error ? reason.message : 'Offer could not be saved. Please retry.',
        )
      return false
    } finally {
      offerPending.current = false
    }
  }
  const withdrawOffer = async (offer: SupplierOffer) => {
    if (buyer) return false
    if (offerPending.current) return false
    offerPending.current = true
    setOffersError('')
    try {
      await api.withdrawOffer(offer)
      await reloadOffers()
      return true
    } catch (reason) {
      if (reason instanceof SessionEnded) onExpired()
      else
        setOffersError(
          reason instanceof Error ? reason.message : 'Offer could not be withdrawn. Please retry.',
        )
      return false
    } finally {
      offerPending.current = false
    }
  }
  const offerHistory = async (id: string): Promise<SupplierOfferRevision[]> => {
    if (buyer) throw new Error('Supplier offer history is unavailable in the Purchasing workspace.')
    return api.offerHistory(id)
  }

  const save = async (path: string, body: object) => {
    if (pending.current) return false
    pending.current = true
    sequence.current++
    setBusy(true)
    setError('')
    try {
      await api.save(path, body)
      await reload()
      return true
    } catch (reason) {
      failure(reason)
      return false
    } finally {
      setBusy(false)
      pending.current = false
    }
  }
  const offerStateIsCurrent = !buyer && offersScope === offerScope
  const portal: Portal | null = data && {
    data,
    error,
    busy,
    save,
    reload: () => void reload(),
    profile: async (changes) => {
      const { name, phone, company, theme, notifications, version } = {
        ...data.profile,
        ...changes,
      }
      if (!(await save('profile', { name, phone, company, theme, notifications, version })))
        throw new Error('Unable to save this profile. Check the entered values and retry.')
    },
    password: async (current, next) => {
      try {
        await api.password(current, next)
        onPasswordChanged?.()
      } catch (reason) {
        failure(reason)
        throw reason
      }
    },
    offerProducts: offerStateIsCurrent ? offerProducts : [],
    offers: offerStateIsCurrent ? offers : [],
    offersLoading: !buyer && (!offerStateIsCurrent || offersLoading),
    offersError: offerStateIsCurrent ? offersError : '',
    reloadOffers: () => void reloadOffers(),
    saveOffer,
    withdrawOffer,
    offerHistory,
  }
  return { portal, error, reload: () => void reload() }
}
