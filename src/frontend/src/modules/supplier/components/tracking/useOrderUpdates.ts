import { useState } from 'react'
import { deliveryNoteSubmission } from '../../services/workflowPresentation'
import type { Portal, PortalOrder } from '../../types/portal'

/** Saves shipment updates, delivery notes and invoices. Only one update can run at a time. */
export function useOrderUpdates(portal: Portal, onSaved: (notice: string) => void) {
  const [pending, setPending] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const [failure, setFailure] = useState('')

  const run = async (path: string, body: object, savedNotice: string, failureText: string) => {
    if (pending) return
    setAttempted(true)
    setFailure('')
    setPending(true)
    try {
      if (await portal.save(path, body)) onSaved(savedNotice)
      else setFailure(failureText)
    } finally {
      setPending(false)
    }
  }

  return {
    pending,
    // portal.error can still hold a message from another page, so it is shown only after an attempt.
    error: attempted ? portal.error || failure : '',
    clearError: () => {
      setAttempted(false)
      setFailure('')
    },
    updateShipment: (order: PortalOrder, status: string, note: string) =>
      run(
        `orders/${order.id}/shipment`,
        { version: order.version, status, note },
        `${order.reference} · ${status}. Purchasing has been notified.`,
        'The shipment update was not saved. Review the server message and retry.',
      ),
    issueDeliveryNote: async (order: PortalOrder, quantities: Record<string, string>) => {
      const { valid, lines } = deliveryNoteSubmission(order, quantities)
      if (!valid) return
      await run(
        `orders/${order.id}/delivery-note`,
        { version: order.version, lines },
        `${order.reference} · delivery note issued. Warehouse receipt remains separate.`,
        'The delivery note was not issued. Review the server message and retry.',
      )
    },
    sendInvoice: async (order: PortalOrder) => {
      if (!order.canInvoice || order.invoicedAt) return
      await run(
        `orders/${order.id}/invoice`,
        { version: order.version },
        `${order.reference} · Invoice issued. Purchasing has been notified.`,
        'The invoice was not issued. Review the server message and retry.',
      )
    },
  }
}

export type OrderUpdates = ReturnType<typeof useOrderUpdates>
