import { useState } from 'react'
import { useWarehouse } from '../../data/warehouseStore'
import type { PageNotice } from '../../types/warehouseTypes'

/** The new replenishment window. Its draft stays when the window is closed or a save fails. */
export function useReplenishmentForm(notify: (notice: PageNotice) => void) {
  const { createReplenishmentRequest, isRealMode } = useWarehouse()
  const [isOpen, setIsOpen] = useState(false)
  const [items, setItems] = useState('')
  const [quantities, setQuantities] = useState(isRealMode ? '' : '100 units')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const canSubmit = !submitting && items.trim() !== '' && quantities.trim() !== ''

  const submit = async () => {
    if (!canSubmit) return
    setSubmitting(true)
    try {
      await createReplenishmentRequest({
        items: items.trim(),
        quantities: quantities.trim(),
        purchasingOfficer: isRealMode ? undefined : 'Sakith Wijesinghe',
        notes: notes.trim(),
      })
      setIsOpen(false)
      setItems('')
      setNotes('')
      notify({
        title: 'Replenishment Request Recorded',
        desc: 'The requisition is available in warehouse replenishment history.',
      })
    } catch {
      // The provider already shows the error. Keep the window and its draft open.
    } finally {
      setSubmitting(false)
    }
  }

  return {
    isOpen,
    items,
    setItems,
    quantities,
    setQuantities,
    notes,
    setNotes,
    submitting,
    canSubmit,
    open: () => setIsOpen(true),
    close: () => setIsOpen(false),
    submit,
  }
}
