import { useMemo, useState, type ReactElement } from 'react'
import './App.css'
import { AccountWithoutDashboard } from './app/AccountWithoutDashboard'
import { appMode } from './app/config'
import { LoginPage } from './app/LoginPage'
import { useSession, type SessionEndReason } from './app/useSession'
import type { DashboardTheme } from './layouts/DashboardLayout'
import { AdminDashboard } from './modules/admin'
import { BranchManagerModule } from './modules/branch'
import { BranchStaffModule } from './modules/branch-staff'
import { PurchasingModule, RealPurchasingModule } from './modules/purchasing'
import { ChatSession } from './modules/shared/chat/ChatSession'
import { SettingsAccess } from './modules/shared/settings/useSettingsAccount'
import { EmailVerificationContext } from './modules/shared/settings/emailVerificationContext'
import { SupplierModule } from './modules/supplier'
import { WarehouseManagerPortal } from './modules/warehouse'
import { WarehouseStaffModule } from './modules/warehouse-staff'
import type { Session } from './services/auth'
import { createAccountSecurityService } from './services/passwordRecoveryService'
import AccountSecurityPage from './shared/auth/AccountSecurityPage'

const accountSecurity = createAccountSecurityService(appMode)

/** Gives a signed-in portal its chat updates and the email verification used in Settings. */
function PortalServices({
  session,
  replace,
  end,
  children,
}: {
  session: Session
  replace: (next: Session, expected: Session) => void
  end: (expected: Session, reason: SessionEndReason) => void
  children: ReactElement
}) {
  const adapter = useMemo(
    () =>
      accountSecurity.forSettings(
        session,
        (next) => replace(next, session),
        () => end(session, 'expired'),
      ),
    [session, replace, end],
  )
  const access = useMemo(
    () => (session.mode === 'real' ? { session, expire: () => end(session, 'expired') } : null),
    [session, end],
  )
  const portal = (
    <EmailVerificationContext.Provider value={adapter}>
      <SettingsAccess.Provider value={access}>{children}</SettingsAccess.Provider>
    </EmailVerificationContext.Provider>
  )
  return session.mode === 'real' ? <ChatSession session={session}>{portal}</ChatSession> : portal
}

function App() {
  const [theme, setTheme] = useState<DashboardTheme>('light')
  const [username, setUsername] = useState('')
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false)
  const {
    session,
    restoring,
    signingIn,
    error,
    notice,
    verification,
    clearError,
    signIn,
    signOut,
    acceptSession,
    endSession,
    verifyAccess,
  } = useSession()

  if (restoring) {
    return (
      <main className={`aurevix-auth aurevix-auth--${theme}`} aria-busy="true">
        <div className="aurevix-session-restore">
          <p role="status">Restoring your secure session…</p>
        </div>
      </main>
    )
  }

  if (session?.mode === 'real' && session.setupStep) {
    return (
      <AccountSecurityPage
        key={session.setupStep}
        theme={theme}
        onThemeChange={setTheme}
        service={accountSecurity}
        session={session}
        onBack={() => void signOut()}
        onSession={(next) => acceptSession(next, session)}
      />
    )
  }

  if (!session && forgotPasswordOpen) {
    return (
      <AccountSecurityPage
        service={accountSecurity}
        theme={theme}
        onThemeChange={setTheme}
        onBack={() => setForgotPasswordOpen(false)}
      />
    )
  }

  if (!session) {
    return (
      <LoginPage
        theme={theme}
        onThemeChange={setTheme}
        username={username}
        onUsernameChange={setUsername}
        signingIn={signingIn}
        error={error}
        notice={notice}
        onSignIn={signIn}
        onForgotPassword={() => {
          clearError()
          setForgotPasswordOpen(true)
        }}
      />
    )
  }

  const portalProps = {
    session,
    theme,
    onThemeChange: setTheme,
    onLogout: () => void signOut(),
    onExpired: () => endSession(session, 'expired'),
    onPasswordChanged: () => endSession(session, 'passwordChanged'),
  }
  const withServices = (portal: ReactElement) => (
    <PortalServices
      key={session.user.id}
      session={session}
      replace={acceptSession}
      end={endSession}
    >
      {portal}
    </PortalServices>
  )

  // The order matters for an account with more than one role: the first match opens.
  if (session?.mode === 'demo' && session.user.roles.includes('PurchasingManager'))
    return <PurchasingModule {...portalProps} session={session} />
  if (session && session.user.roles.includes('Admin'))
    return withServices(<AdminDashboard {...portalProps} onSessionEnded={endSession} />)
  if (session.mode === 'real' && session.user.roles.includes('PurchasingManager'))
    return withServices(<RealPurchasingModule {...portalProps} session={session} />)
  if (session.user.roles.includes('BranchManager'))
    return withServices(<BranchManagerModule {...portalProps} />)
  if (session.user.roles.includes('BranchStaff'))
    return withServices(<BranchStaffModule {...portalProps} />)
  if (session.user.roles.includes('WarehouseStaff'))
    return withServices(<WarehouseStaffModule key={session.user.id} {...portalProps} />)
  if (session.user.roles.includes('Supplier'))
    return withServices(<SupplierModule key={session.user.id} {...portalProps} />)
  if (session.user.roles.includes('WarehouseManager'))
    return withServices(<WarehouseManagerPortal key={session.user.id} {...portalProps} />)

  return (
    <AccountWithoutDashboard
      session={session}
      verification={verification}
      onVerify={() => void verifyAccess()}
      onLogout={() => void signOut()}
    />
  )
}

export default App
