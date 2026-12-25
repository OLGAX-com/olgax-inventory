import { useEffect, useRef, useState } from 'react'
import { errorText } from '../../../utils/errorText'
import type {
  SharedChatContact,
  SharedChatContactPage,
  SharedChatRole,
  SharedChatService,
} from './types'

const typingPauseMs = 250

type SearchFilter = { query: string; role: SharedChatRole }

/** Finds matching contacts in a list that is already loaded (Demo mode). */
export function filterContacts(contacts: SharedChatContact[], { query, role }: SearchFilter) {
  const wanted = query.trim().toLowerCase()
  return contacts.filter((contact) => {
    const roles = contact.role.split(',').map((value) => value.trim())
    return (
      `${contact.name} ${contact.username} ${contact.role}`.toLowerCase().includes(wanted) &&
      (!role || roles.includes(role))
    )
  })
}

/** Joins two result pages. A contact can appear in both when accounts change in between. */
export function joinContacts(current: SharedChatContact[], next: SharedChatContact[]) {
  return [...new Map([...current, ...next].map((contact) => [contact.id, contact])).values()]
}

/** Searches the user directory of the API, or only the given contacts when there is no API. */
export function useContactSearch(
  contacts: SharedChatContact[],
  searchContacts: SharedChatService['searchContacts'],
  initialQuery: string,
) {
  const [filter, setFilter] = useState<SearchFilter>({ query: initialQuery, role: '' })
  const [result, setResult] = useState<SharedChatContactPage | null>(null)
  const [error, setError] = useState('')
  const [searching, setSearching] = useState(false)
  const request = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!searchContacts) return
    const controller = new AbortController()
    request.current = controller
    const timer = window.setTimeout(() => {
      setSearching(true)
      searchContacts(filter.query.trim().replace(/^@/, ''), 1, filter.role, controller.signal)
        .then((page) => {
          if (!controller.signal.aborted) setResult(page)
        })
        .catch((reason) => {
          if (!controller.signal.aborted)
            setError(errorText(reason, 'Could not search authorized contacts.'))
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false)
        })
    }, typingPauseMs)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [searchContacts, filter])

  /** Starts a new search. Calling it without a change repeats the last search. */
  const search = (change: Partial<SearchFilter> = {}) => {
    request.current?.abort()
    setResult(null)
    setError('')
    setSearching(false)
    setFilter((current) => ({ ...current, ...change }))
  }

  const loadMore = async () => {
    const signal = request.current?.signal
    if (!searchContacts || !result?.hasMore || !signal || signal.aborted || searching) return
    setSearching(true)
    setError('')
    try {
      const query = filter.query.trim().replace(/^@/, '')
      const next = await searchContacts(query, result.page + 1, filter.role, signal)
      if (!signal.aborted) setResult({ ...next, items: joinContacts(result.items, next.items) })
    } catch (reason) {
      if (!signal.aborted) setError(errorText(reason, 'Could not load more active users.'))
    } finally {
      if (!signal.aborted) setSearching(false)
    }
  }

  const candidates = searchContacts ? (result?.items ?? []) : filterContacts(contacts, filter)
  const finished = searchContacts ? result !== null : filter.query.trim().length >= 2
  return {
    filter,
    candidates,
    totalCount: result?.totalCount ?? 0,
    hasMore: result?.hasMore ?? false,
    nothingFound: finished && !searching && !error && candidates.length === 0,
    searching,
    error,
    search,
    loadMore,
  }
}
