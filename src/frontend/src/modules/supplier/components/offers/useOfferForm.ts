import { useState, type FormEvent } from 'react'
import { preserveUnchangedDateTimeUtc, utcToLocalDateTimeInput } from '../../../../utils/dateTime'
import { emptyOfferForm, offerFormError, type OfferForm } from '../../services/offerRules'
import type { Portal, SupplierOffer } from '../../types/portal'

/** Keeps the text of the offer form. The same form publishes a new offer and edits an existing one. */
export function useOfferForm(portal: Portal, onSaved: (notice: string) => void) {
  const [form, setForm] = useState<OfferForm>(emptyOfferForm)
  const [editing, setEditing] = useState<SupplierOffer>()
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const open = (offer?: SupplierOffer) => {
    setEditing(offer)
    setForm(
      offer
        ? {
            productSkuId: offer.productSkuId,
            unitPrice: String(offer.unitPrice),
            availableQuantity: String(offer.availableQuantity ?? ''),
            validUntil: utcToLocalDateTimeInput(offer.validUntilUtc),
          }
        : emptyOfferForm,
    )
    setError('')
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const problem = offerFormError(form)
    setError(problem)
    if (problem) return
    setSaving(true)
    const saved = await portal.saveOffer(
      {
        productSkuId: form.productSkuId,
        unitPrice: Number(form.unitPrice),
        availableQuantity: form.availableQuantity === '' ? null : Number(form.availableQuantity),
        // The input has no seconds. An expiry the user did not change keeps its exact time.
        validUntilUtc: preserveUnchangedDateTimeUtc(
          editing?.validUntilUtc ?? null,
          utcToLocalDateTimeInput(editing?.validUntilUtc ?? null),
          form.validUntil,
        ),
      },
      editing,
    )
    setSaving(false)
    if (!saved) {
      setError('Offer could not be saved.')
      return
    }
    onSaved(editing ? 'Offer updated.' : 'Offer published.')
    open()
  }

  return {
    form,
    editing,
    error,
    saving,
    open,
    save,
    change: (changes: Partial<OfferForm>) => setForm((current) => ({ ...current, ...changes })),
  }
}
