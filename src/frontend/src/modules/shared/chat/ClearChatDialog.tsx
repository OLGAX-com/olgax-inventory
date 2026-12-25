import { useRef, useState, type RefObject } from 'react'
import { errorText } from '../../../utils/errorText'
import { keepFocusInside } from '../../../utils/focus'
import type { SharedChatContact } from './types'
import { useWindowFocus } from './useWindowFocus'

type ClearChatDialogProps = {
  contact: SharedChatContact
  openButton: RefObject<HTMLButtonElement | null>
  onClear: () => Promise<void>
  onClose: () => void
}

export function ClearChatDialog({ contact, openButton, onClear, onClose }: ClearChatDialogProps) {
  const [clearing, setClearing] = useState(false)
  const [error, setError] = useState('')
  const cancelButton = useRef<HTMLButtonElement>(null)
  useWindowFocus(cancelButton, openButton)

  const clear = async () => {
    if (clearing) return
    setClearing(true)
    setError('')
    try {
      await onClear()
    } catch (reason) {
      setError(errorText(reason, 'Could not clear this chat. Please retry.'))
      setClearing(false)
    }
  }

  return (
    <div className="sp-chat-backdrop" role="presentation">
      <section
        className="sp-chat-dialog sp-chat-clear-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="sp-chat-clear-title"
        aria-describedby="sp-chat-clear-description"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !clearing) {
            event.stopPropagation()
            onClose()
          }
          keepFocusInside(event, event.currentTarget)
        }}
      >
        <h2 id="sp-chat-clear-title">Clear chat with {contact.name}?</h2>
        <p id="sp-chat-clear-description">
          This clears the existing messages from your chat history only. The other person's chat
          history is unchanged. New messages will still appear here.
        </p>
        {error && (
          <p className="sp-chat-error" role="alert">
            {error}
          </p>
        )}
        <div className="sp-chat-clear-actions">
          <button
            type="button"
            ref={cancelButton}
            className="sp-chat-secondary"
            disabled={clearing}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="sp-chat-danger"
            disabled={clearing}
            onClick={() => void clear()}
          >
            {clearing ? 'Clearing…' : 'Clear chat'}
          </button>
        </div>
      </section>
    </div>
  )
}
