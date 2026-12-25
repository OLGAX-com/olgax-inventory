import { useState } from 'react'
import type { RealSession } from '../../../../services/auth'
import { useSupplier } from '../../services/useSupplier'

/** The Purchasing Manager's side of the supplier portal: supplier records and one notice line. */
export function useBuyerInbox(session: RealSession, onExpired: () => void) {
  const { portal, reload, error } = useSupplier(session, true, onExpired)
  const [notice, setNotice] = useState('')
  const send = async (path: string, body: object) => {
    setNotice('')
    const sent = (await portal?.save(path, body)) ?? false
    if (sent) setNotice('Update sent to the supplier.')
    return sent
  }
  const nameOf = (contactId: string | null) =>
    portal?.data.contacts.find((contact) => contact.id === contactId)?.username ??
    'Unavailable account'
  return { portal, reload, error, notice, setNotice, send, nameOf }
}

export type BuyerInbox = ReturnType<typeof useBuyerInbox>
