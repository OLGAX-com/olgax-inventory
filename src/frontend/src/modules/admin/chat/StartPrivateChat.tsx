import { useEffect, useId, useState } from 'react'
import type { ChatContact } from '../../purchasing/chat/types'
import { AccessErrors, AdminDialog } from '../components/AccessUI'
import type { AdminPrivateChatService } from './types'
import { chatUsernameError, contactLocation } from './utils'

export function StartPrivateChat({
  service,
  onClose,
  onOpen,
  busy,
}: {
  service: AdminPrivateChatService
  onClose: () => void
  onOpen: (id: string) => Promise<void>
  busy: boolean
}) {
  const [query, setQuery] = useState(''),
    [selectedId, setSelectedId] = useState(''),
    [errors, setErrors] = useState<Record<string, string>>({})
  const [result, setResult] = useState<{
      query: string
      contacts: ChatContact[]
      error: string
    } | null>(null),
    [attempt, setAttempt] = useState(0)
  const id = useId(),
    invalid = chatUsernameError(query)
  useEffect(() => {
    if (invalid) return
    let active = true
    service
      .searchContacts(query)
      .then((contacts) => {
        if (active) setResult({ query, contacts, error: '' })
      })
      .catch((error) => {
        if (active)
          setResult({
            query,
            contacts: [],
            error:
              error instanceof Error
                ? error.message
                : 'Contact search is unavailable. Please retry.',
          })
      })
    return () => {
      active = false
    }
  }, [service, query, invalid, attempt])
  const current = result?.query === query ? result : null
  const contact =
    current?.contacts.find((person) => person.id === selectedId) ??
    (current?.contacts.length === 1 ? current.contacts[0] : null)
  return (
    <AdminDialog
      title="Start a Private Chat"
      subtitle="Enter a registered AUREVIX username to find a user."
      onClose={onClose}
      className="av-a11-start"
    >
      <form
        noValidate
        onSubmit={async (event) => {
          event.preventDefault()
          if (busy) return
          if (invalid || !contact) {
            setErrors({
              username: invalid || current?.error || 'Select a permitted registered demo user.',
            })
            return
          }
          setErrors({})
          try {
            await onOpen(contact.id)
          } catch (error) {
            setErrors({
              form:
                error instanceof Error ? error.message : 'The conversation could not be opened.',
            })
          }
        }}
      >
        <AccessErrors errors={errors} />
        <label className="av-a11-lookup-label" htmlFor={id}>
          USERNAME
        </label>
        <div className="av-a11-lookup-input">
          <span aria-hidden="true">⌕</span>
          <input
            id={id}
            autoFocus
            type="search"
            autoComplete="off"
            maxLength={120}
            placeholder="Search @username..."
            value={query}
            disabled={busy}
            aria-invalid={
              (!!query && !!invalid) || !!current?.error || !!errors.username || undefined
            }
            aria-describedby={`${id}-summary`}
            onChange={(event) => {
              setQuery(event.target.value)
              setSelectedId('')
              setErrors({})
            }}
          />
        </div>
        <p className="av-a11-lookup-summary" id={`${id}-summary`} role="status">
          {invalid
            ? query
              ? invalid
              : 'Enter a username to find a registered demo user.'
            : !current
              ? 'Searching registered demo users…'
              : current.error ||
                `${current.contacts.length} matching ${current.contacts.length === 1 ? 'user' : 'users'}`}
        </p>
        {!invalid && current?.error && (
          <button
            type="button"
            className="av-access-secondary"
            onClick={() => setAttempt((value) => value + 1)}
          >
            Retry contact search
          </button>
        )}
        <ul
          className="av-a11-lookup-results"
          onKeyDown={(event) => {
            if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
            const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button')],
              index = buttons.indexOf(document.activeElement as HTMLButtonElement)
            const next =
              event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? buttons.length - 1
                  : Math.max(
                      0,
                      Math.min(buttons.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)),
                    )
            if (buttons[next]) {
              event.preventDefault()
              buttons[next].focus()
              buttons[next].click()
            }
          }}
        >
          {!invalid &&
            current?.contacts.map((person) => (
              <li key={person.id}>
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={contact?.id === person.id}
                  onClick={() => setSelectedId(person.id)}
                >
                  <span className="av-a11-avatar" aria-hidden="true">
                    {person.initials}
                  </span>
                  <span>
                    <strong>{person.name}</strong>
                    <span>@{person.username}</span>
                    <span>{contactLocation(person)}</span>
                    <small>1-to-1 only</small>
                  </span>
                </button>
              </li>
            ))}
        </ul>
        {!invalid && current && !current.error && !current.contacts.length && (
          <p className="av-a11-no-results">
            No permitted registered demo users match this username.
          </p>
        )}
        <button
          type="submit"
          className="av-access-primary av-a11-start-submit"
          disabled={busy || !contact || !!invalid}
        >
          {busy ? 'Opening…' : 'Start Private Conversation →'}
        </button>
        <p className="av-a11-start-note">
          Only registered users you are authorized to contact should appear in a production search
          result. This finite demo list grants no production permissions.
        </p>
      </form>
      <button
        type="button"
        className="av-a11-start-close"
        aria-label="Close private chat search"
        onClick={onClose}
      >
        ×
      </button>
    </AdminDialog>
  )
}
