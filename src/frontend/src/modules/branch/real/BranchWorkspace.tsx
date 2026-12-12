import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import type { RealSession } from '../../../services/auth'
import { BranchHeader } from '../components/BranchHeader'
import { BranchSidebar } from '../components/BranchSidebar'
import { HomePage } from '../pages/HomePage'
import { StaffSidebar, StaffHeaderView } from '../../branch-staff/components/StaffChrome'
import { StaffHomeView } from '../../branch-staff/pages/Home'
import type { StaffPage } from '../../branch-staff/types/staffTypes'
import { branchApi, SessionExpired, type Workspace } from './branchApi'
import { BranchWorkflow } from './BranchWorkflow'
import { BranchIcon } from '../components/BranchIcon'
import { ManagerNotifications } from './ManagerNotifications'
import { BranchChat } from './BranchChat'
import { PasswordSettings } from './PasswordSettings'
import { PersonalProfile } from './PersonalProfile'
import '../styles/real.css'

declare const __AUREVIX_MANAGER_PREVIEW__: boolean
const Preview = typeof __AUREVIX_MANAGER_PREVIEW__ !== 'undefined' && __AUREVIX_MANAGER_PREVIEW__
  ? lazy(() => import('./preview/ManagerPreview')) : null

type Props = {
  session: RealSession
  theme: 'light' | 'dark'
  onThemeChange: (t: 'light' | 'dark') => void
  onLogout: () => void
  onExpired: () => void
  onPasswordChanged?: () => void
}
export function BranchWorkspace({ session, theme, onThemeChange, onLogout, onExpired, onPasswordChanged }: Props) {
  const manager = session.user.roles.includes('BranchManager')
  const [page, setPage] = useState('home'),
    [mobile, setMobile] = useState(false)
  const [data, setData] = useState<Workspace>(),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false),
    [alerts, setAlerts] = useState(false)
  const lock = useRef(false)
  const expired = useRef(onExpired)
  useEffect(() => {
    expired.current = onExpired
  }, [onExpired])
  const reads = useRef({ version: 0 })
  const report = useCallback((e: unknown) => {
    if (e instanceof SessionExpired) expired.current()
    else setError(e instanceof Error ? e.message : 'Connection failed.')
  }, [])
  const refresh = useCallback(async () => {
    const read = ++reads.current.version
    try {
      const result = await branchApi(session, 'workspace')
      if (read !== reads.current.version) return
      if (!result) throw new Error('Branch data unavailable.')
      setData(result)
      setError('')
      onThemeChange(result.member.theme)
    } catch (e) {
      if (read !== reads.current.version) return
      setData(undefined)
      report(e)
    }
  }, [session, onThemeChange, report])
  useEffect(() => {
    const generation = reads.current
    let active = true
    void Promise.resolve().then(() => { if (active) return refresh() })
    return () => {
      active = false
      generation.version++
    }
  }, [refresh])
  useEffect(() => {
    if (page !== 'chat') return
    const tick = window.setInterval(() => {
      if (!lock.current && document.visibilityState === 'visible') void refresh()
    }, 15000)
    return () => window.clearInterval(tick)
  }, [page, refresh])
  const save = async (path: string, method: string, body: unknown) => {
    if (lock.current) return false
    lock.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await branchApi(session, path, method, body)
      setNotice('Saved.')
      await refresh()
      return true
    } catch (e) {
      report(e)
      return false
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  const nav = (p: string) => {
    if (manager) setMobile(false)
    setPage(p)
    setError('')
    setNotice('')
    setAlerts(false)
  }
  const header = {
    username: session.user.username,
    theme,
    onThemeChange: (t: 'light' | 'dark') => {
      void save('settings', 'PUT', { theme: t })
    },
    onLogout,
    onNavigate: nav,
    onMenuClick: () => setMobile(true),
    branchName: data?.member.name ?? 'Branch workspace',
  }
  const issues =
    data?.entries.filter(
      (e) =>
        (e.actorId !== session.user.id || e.reviewedUtc) &&
        (manager || e.recipientId === session.user.id || e.actorId === session.user.id) &&
        (!data.member.notificationsReadUtc ||
          (e.reviewedUtc ?? e.createdUtc) > data.member.notificationsReadUtc)
    ) ?? []
  const low = data?.stocks.filter((s) => s.quantity <= s.threshold) ?? []
  const notifications = (
    <div className="bm-action-anchor">
      <button
        aria-label="Branch notifications"
        aria-expanded={alerts}
        onClick={() => setAlerts(!alerts)}
      >
        <BranchIcon name="bell" />
        {issues.length + low.length}
      </button>
      {alerts && (
        <section className="bm-popover branch-alerts">
          <strong>Notifications</strong>
          {issues.length > 0 && (
            <button onClick={() => void save('notifications/read', 'PUT', {})}>
              Mark activity read
            </button>
          )}
          {!issues.length && !low.length && <p>No pending alerts.</p>}
          {issues.map((e) => (
            <p key={e.id}>
              {e.kind} · {e.note}
            </p>
          ))}
          {low.map((s) => (
            <p key={s.skuId}>
              {data?.catalog.find((i) => i.id === s.skuId)?.name} · {s.quantity} on hand
            </p>
          ))}
        </section>
      )}
    </div>
  )
  const today = new Date().toISOString().slice(0, 10)
  const mine =
    data?.entries.filter((e) => e.actorId === session.user.id && e.createdUtc.startsWith(today)) ??
    []
  const content = (
    <>
      {error && (
        <p role="alert">
          {error} <button onClick={() => void refresh()}>Reload</button>
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {!data && !error && <p role="status">Loading branch workspace…</p>}
      {data && (
        <>
          {manager && Preview && <span className="bm-preview-indicator">Development preview · sample panels are labelled</span>}
          <button className="branch-refresh" disabled={busy} onClick={() => void refresh()}>
            Refresh
          </button>
          <fieldset className="branch-content" disabled={busy}>
            {page === 'home' ? (
              manager ? (
                <HomePage workspace={data} onNavigate={nav} />
              ) : (
                <StaffHomeView
                  navigate={nav}
                  live={{
                    name: data.member.fullName ?? session.user.username,
                    branch: data.member.name,
                    scans: mine.filter((e) => e.kind === 'Scan').length,
                    updates: mine.filter((e) => e.kind === 'Count').length,
                    issues: mine.filter((e) => ['Damage', 'Expiry', 'Near expiry'].includes(e.kind))
                      .length,
                  }}
                  tasks={data.entries
                    .filter((e) => e.kind === 'Task' && e.recipientId === session.user.id)
                    .map((e) => ({
                      id: e.id,
                      title: e.note,
                      detail: new Date(e.createdUtc).toLocaleDateString(),
                      status: e.status,
                      tone: 'blue',
                    }))}
                  activities={data.entries
                    .filter((e) => ['Count', 'Scan'].includes(e.kind))
                    .map((e) => {
                      const item = data.catalog.find((x) => x.id === e.productSkuId)
                      return {
                        id: e.id,
                        product: item?.name ?? '',
                        sku: item?.sku ?? '',
                        action: e.kind,
                        qty: e.quantity,
                        time: new Date(e.createdUtc).toLocaleString(),
                        status: e.status,
                      }
                    })}
                  changeTask={(id) => void save('entries/' + id, 'PATCH', { status: 'Completed' })}
                />
              )
            ) : page === 'chat' ? (
              <BranchChat
                data={data}
                actor={session.user.id}
                send={(recipientId, note) =>
                  save('entries', 'POST', {
                    kind: 'Message',
                    recipientId,
                    note,
                    skuId: null,
                    quantity: 0,
                  })
                }
              />
            ) : page === 'profile' ? (
              <PersonalProfile session={session} data={data} save={save} onExpired={onExpired} />
            ) : (
              <div className={manager ? "bm-manager-forms" : page === "settings" ? "bs-shared-settings" : "branch-forms"}>
                <BranchWorkflow
                  key={page}
                  data={data}
                  page={page}
                  manager={manager}
                  actor={session.user.id}
                  save={save}
                  passwordPanel={
                    page === 'settings' ? (
                      <PasswordSettings
                        session={session}
                        onExpired={onExpired}
                        onPasswordChanged={onPasswordChanged}
                        manager={manager}
                      />
                    ) : undefined
                  }
                />
              </div>
            )}
          </fieldset>
          {manager && Preview && <Suspense fallback={<p role="status">Loading preview…</p>}><Preview key={page} page={page}/></Suspense>}
        </>
      )}
    </>
  )
  return manager ? (
    <div className={'bm-shell bm-real-manager bm-shell--' + theme}>
      <BranchSidebar
        activePage={page}
        onNavigate={nav}
        onLogout={onLogout}
        mobileOpen={mobile}
        onMobileClose={() => setMobile(false)}
      />
      <div className="bm-workspace">
        <BranchHeader {...header} notifications={<ManagerNotifications key={page} data={data} issues={issues} low={low} theme={theme} busy={busy}
          deliveryPreview={data && Preview ? <Suspense fallback={null}><Preview page="notifications"/></Suspense> : null}
          read={()=>void save('notifications/read','PUT',{})}/>}/>
        <main className="bm-main">{content}</main>
      </div>
    </div>
  ) : (
    <div className={'bs-shell bs-shell--' + theme}>
      <StaffSidebar
        page={page as StaffPage}
        setPage={nav}
        onLogout={onLogout}
        mobileOpen={mobile}
        setMobileOpen={setMobile}
      />
      <div className="bs-workspace">
        <StaffHeaderView
          {...header}
          onMenu={() => setMobile(true)}
          notifications={notifications}
          profile={{ photo: '', displayName: data?.member.fullName ?? session.user.username }}
        />
        <main className="bs-content">{content}</main>
      </div>
    </div>
  )
}
