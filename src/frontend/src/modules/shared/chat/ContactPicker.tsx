import { useRef, useState, type RefObject } from 'react'
import { errorText } from '../../../utils/errorText'
import { keepFocusInside } from '../../../utils/focus'
import {
  sharedChatRoleOptions,
  type SharedChatContact,
  type SharedChatRole,
  type SharedChatService,
} from './types'
import { useContactSearch } from './useContactSearch'
import { useWindowFocus } from './useWindowFocus'

type ContactPickerProps = {
  contacts: SharedChatContact[]
  searchContacts: SharedChatService['searchContacts']
  initialQuery: string
  openButton: RefObject<HTMLButtonElement | null>
  opening: boolean
  onStart: (contact: SharedChatContact) => Promise<void>
  onClose: () => void
}

function ContactOption({
  contact,
  selected,
  disabled,
  onSelect,
}: {
  contact: SharedChatContact
  selected: boolean
  disabled: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      className={selected ? 'is-selected' : ''}
      onClick={onSelect}
    >
      <span className="sp-chat-avatar">{contact.initials}</span>
      <span>
        <strong>{contact.name}</strong>
        <small>{contact.username}</small>
        <small>
          {contact.role}
          {contact.setupPending ? ' · Account setup pending' : ''}
        </small>
      </span>
    </button>
  )
}

/** Window where the user chooses a person for a new private chat. */
export function ContactPicker({
  contacts,
  searchContacts,
  initialQuery,
  openButton,
  opening,
  onStart,
  onClose,
}: ContactPickerProps) {
  const [selectedId, setSelectedId] = useState('')
  const [openError, setOpenError] = useState('')
  const searchInput = useRef<HTMLInputElement>(null)
  useWindowFocus(searchInput, openButton)
  const directory = useContactSearch(contacts, searchContacts, initialQuery)
  const { candidates, searching } = directory

  const search: typeof directory.search = (change) => {
    setSelectedId('')
    setOpenError('')
    directory.search(change)
  }

  const start = async () => {
    const contact = candidates.find((item) => item.id === selectedId)
    if (!contact || opening || searching) return
    setOpenError('')
    try {
      await onStart(contact)
    } catch (reason) {
      setOpenError(errorText(reason, 'Could not open this conversation.'))
    }
  }

  return (
    <div
      className="sp-chat-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !opening) onClose()
      }}
    >
      <section
        className="sp-chat-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sp-chat-dialog-title"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !opening) {
            event.stopPropagation()
            onClose()
          }
          keepFocusInside(event, event.currentTarget)
        }}
      >
        <header>
          <div>
            <h2 id="sp-chat-dialog-title">Start a Private Chat</h2>
            <p>Choose any active AUREVIX account, including newly created users.</p>
          </div>
          <button type="button" aria-label="Close" disabled={opening} onClick={onClose}>
            ×
          </button>
        </header>
        <label>
          FILTER BY ROLE
          <select
            aria-label="Filter contacts by role"
            disabled={opening}
            value={directory.filter.role}
            onChange={(event) => search({ role: event.target.value as SharedChatRole })}
          >
            {sharedChatRoleOptions.map((option) => (
              <option key={option.value || 'all'} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          SEARCH USERS
          <input
            ref={searchInput}
            type="search"
            disabled={opening}
            value={directory.filter.query}
            onChange={(event) => search({ query: event.target.value })}
            placeholder="Search username or display name..."
          />
        </label>
        <p className="sp-chat-result-count">
          {searchContacts
            ? `${candidates.length} of ${directory.totalCount} active users`
            : `${candidates.length} matching ${candidates.length === 1 ? 'user' : 'users'}`}
        </p>
        {directory.error && (
          <p className="sp-chat-error" role="alert">
            {directory.error}
            <button type="button" onClick={() => search()}>
              Retry
            </button>
          </p>
        )}
        {openError && (
          <p className="sp-chat-error" role="alert">
            {openError}
          </p>
        )}
        {searching && <p role="status">Searching active users…</p>}
        <div className="sp-chat-results">
          {candidates.map((contact) => (
            <ContactOption
              key={contact.id}
              contact={contact}
              selected={contact.id === selectedId}
              disabled={opening || searching}
              onSelect={() => setSelectedId(contact.id)}
            />
          ))}
        </div>
        {directory.hasMore && (
          <button
            type="button"
            disabled={searching || opening}
            onClick={() => void directory.loadMore()}
          >
            {searching ? 'Loading…' : 'Load more active users'}
          </button>
        )}
        {directory.nothingFound && <p role="status">No active users match this search.</p>}
        <button
          className="sp-chat-primary sp-chat-start"
          type="button"
          disabled={opening || searching || !selectedId}
          onClick={() => void start()}
        >
          {opening ? 'Opening…' : 'Start Private Conversation →'}
        </button>
      </section>
    </div>
  )
}
