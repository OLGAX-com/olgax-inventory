import { useState } from 'react'

/** Demo mode only: removes the messages that were saved in this browser. */
export function DemoChatReset({
  disabled,
  onReset,
}: {
  disabled: boolean
  onReset: () => Promise<void>
}) {
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="p-chat-reset">
      <button type="button" disabled={disabled} onClick={() => setConfirming(true)}>
        Reset Chat Demo
      </button>
      {confirming && (
        <div role="alertdialog" aria-label="Reset chat demo">
          <p>Reset local demo chat messages for this browser identity?</p>
          <button type="button" onClick={() => setConfirming(false)}>
            Cancel
          </button>
          <button type="button" onClick={() => void onReset().then(() => setConfirming(false))}>
            Reset chat messages
          </button>
        </div>
      )}
    </div>
  )
}
