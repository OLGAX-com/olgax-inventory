import { dateLabel } from '../../services/presentation'
import { supplierLimits } from '../../services/supplierLimits'
import type { Workspace } from '../../types/portal'

type SupplierEvent = Workspace['events'][number]

export function SupplierUpdate({
  event,
  supplier,
  canReply,
  busy,
  onReply,
}: {
  event: SupplierEvent
  supplier: string
  canReply: boolean
  busy: boolean
  onReply: (text: string) => Promise<boolean>
}) {
  return (
    <article>
      <strong>
        {!event.incoming && 'To '}
        {event.contactId ? '@' + supplier : 'Supplier'}
      </strong>
      <p className="p01-muted">
        {dateLabel(event.at)} {event.reference} {event.status}
      </p>
      <p>{event.text}</p>
      {canReply && (
        <details>
          <summary>Reply to supplier</summary>
          <form
            onSubmit={async (submit) => {
              submit.preventDefault()
              const form = submit.currentTarget
              const text = String(new FormData(form).get('reply')).trim()
              if (text && (await onReply(text))) form.reset()
            }}
          >
            <label>
              Reply to @{supplier}
              <input
                name="reply"
                maxLength={supplierLimits.messageLength}
                required
                pattern=".*\S.*"
                disabled={busy}
              />
            </label>
            <button disabled={busy} type="submit">
              Send reply
            </button>
          </form>
        </details>
      )}
    </article>
  )
}
