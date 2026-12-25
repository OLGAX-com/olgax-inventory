import type { Session } from '../services/auth'

/** Shown when the roles of an account do not match any of the role dashboards. */
export function AccountWithoutDashboard({
  session,
  verification,
  onVerify,
  onLogout,
}: {
  session: Session
  verification: string
  onVerify: () => void
  onLogout: () => void
}) {
  const { username, roles } = session.user
  return (
    <main className="aurevix-dashboard">
      <header className="aurevix-dashboard-header">
        <strong>AUREVIX</strong>
        <button type="button" onClick={onLogout}>
          Logout
        </button>
      </header>
      <section className="aurevix-dashboard-content">
        <p className="aurevix-success">Login Successful</p>
        <h1>Dashboard</h1>
        <p>
          Welcome back, <strong>{username}</strong>!
        </p>
        <div className="aurevix-profile-card">
          <h2>Your Account</h2>
          <p>Username: {username}</p>
          <p>Roles: {roles.join(', ') || 'None'}</p>
          <button type="button" onClick={onVerify}>
            Verify API Access
          </button>
          {verification && <p role="status">{verification}</p>}
        </div>
        <p className="aurevix-demo-note">
          No dashboard is available for this account. Ask an administrator to check its role.
        </p>
      </section>
    </main>
  )
}
