import { useRef, useState } from 'react'
import { supplierErrorMessage } from '../../services/supplierApi'
import type { Portal, SupplierOffer, SupplierOfferRevision } from '../../types/portal'

export function useOfferHistory(portal: Portal) {
  const [offer, setOffer] = useState<SupplierOffer>()
  const [revisions, setRevisions] = useState<SupplierOfferRevision[] | null>(null)
  const [error, setError] = useState('')
  const latestRequest = useRef(0)

  const open = async (selected: SupplierOffer) => {
    // A slow answer for an offer that is no longer open must not replace the current history.
    const request = ++latestRequest.current
    setOffer(selected)
    setRevisions(null)
    setError('')
    try {
      const loaded = await portal.offerHistory(selected.id)
      if (request === latestRequest.current) setRevisions(loaded)
    } catch (reason) {
      if (request === latestRequest.current) setError(supplierErrorMessage(reason))
    }
  }

  const close = () => {
    latestRequest.current++
    setOffer(undefined)
    setRevisions(null)
  }

  return { offer, revisions, error, open, close }
}
