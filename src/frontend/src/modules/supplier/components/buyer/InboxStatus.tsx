import type { BuyerInbox } from './useBuyerInbox'

export function InboxLoading({ error, reload }: Pick<BuyerInbox, 'error' | 'reload'>) {
  return (
    <section className="p01-panel" role={error ? 'alert' : 'status'}>
      {error || 'Loading supplier activity…'}
      {error && <button onClick={reload}>Retry</button>}
    </section>
  )
}

export function InboxControls({ inbox: { portal, reload, notice, error } }: { inbox: BuyerInbox }) {
  return (
    <>
      <button type="button" disabled={portal?.busy} onClick={reload}>
        Refresh
      </button>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </>
  )
}
