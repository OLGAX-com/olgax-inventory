// Keep this order: a later stylesheet replaces equal rules of an earlier one.
import './styles/supplier-remaining-pages.css'
import './styles/supplier-live.css'
import './styles/supplier.css'
import './styles/supplier-purchase-orders.css'
import type { RealSession, Session } from '../../services/auth'
import { useSupplier } from './services/useSupplier'
import { SupplierShell, type Theme } from './SupplierShell'

type Props = {
  session: Session
  theme: Theme
  onThemeChange: (t: Theme) => void
  onLogout: () => void
  onExpired?: () => void
  onPasswordChanged?: () => void
}

export function SupplierModule(props: Props) {
  if (props.session.mode === 'real') return <LiveSupplier {...props} session={props.session} />
  return <SupplierShell {...props} />
}

function LiveSupplier(props: Props & { session: RealSession }) {
  const { portal, error, reload } = useSupplier(
    props.session,
    false,
    props.onExpired ?? props.onLogout,
    props.onPasswordChanged,
  )
  if (!portal)
    return (
      <main className="sp-shell sp-live-load">
        <section className="sp-figma-card">
          <h1>Supplier Portal</h1>
          <p role={error ? 'alert' : 'status'}>{error || 'Loading your workspace…'}</p>
          {error && (
            <button type="button" onClick={reload}>
              Retry
            </button>
          )}
          <button type="button" onClick={props.onLogout}>
            Logout
          </button>
        </section>
      </main>
    )
  return (
    <SupplierShell
      {...props}
      live={portal}
      theme={portal.data.profile.theme}
      onThemeChange={(theme) => {
        void portal.profile({ theme }).catch(() => undefined)
      }}
    />
  )
}
