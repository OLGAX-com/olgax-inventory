import { useEffect, useRef, useState } from 'react'
import type { Session } from '../../../services/auth'
import type { Theme } from '../types/types'
import type { PurchasingRoute } from '../types/domain'
import type { DialogContent } from '../components/FeedbackDialog'
import { AccountPages } from './AccountPages'
import './account.css'
import { FigmaIcon } from '../components/FigmaIcon'
import { browserAccountStorage, createDemoAccountService } from './service'

export function AccountSections({
  section,
  theme,
  navigate,
}: {
  section: 'profile' | 'security'
  theme: Theme
  navigate: (route: PurchasingRoute) => void
}) {
  return (
    <nav className="p10-sections" aria-label="Settings sections">
      {(['profile', 'security'] as const).map((target) => {
        const active = section === target
        const icon =
          target === 'profile'
            ? active
              ? 'profile'
              : 'settings-profile-inactive'
            : active
              ? 'settings-security-active'
              : 'settings'
        return (
          <button
            key={target}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => {
              if (!active) navigate({ screen: 'P10Settings', section: target })
            }}
          >
            <FigmaIcon name={icon} theme={theme} />
            {target === 'profile' ? 'My Profile' : 'Security & Appearance'}
          </button>
        )
      })}
    </nav>
  )
}

export function AccountWorkspace({
  session,
  section = 'profile',
  theme,
  onThemeChange,
  navigate,
  onDirty,
  notify,
}: {
  session: Session
  section?: 'profile' | 'security'
  theme: Theme
  onThemeChange: (theme: Theme) => void
  navigate: (route: PurchasingRoute) => void
  onDirty: (dirty: boolean) => void
  notify: (dialog: DialogContent) => void
}) {
  const [adapter] = useState(() =>
    session.mode === 'demo'
      ? createDemoAccountService(
          session.user.id,
          session.user.username,
          theme,
          browserAccountStorage(),
        )
      : null,
  )
  const [snapshot, setSnapshot] = useState(() => adapter?.read())
  const savedTheme = useRef(theme)
  const [revision, setRevision] = useState(0)
  useEffect(() => () => onThemeChange(savedTheme.current), [onThemeChange, section])
  useEffect(() => {
    if (snapshot && snapshot.account.theme !== savedTheme.current) {
      savedTheme.current = snapshot.account.theme
      onThemeChange(snapshot.account.theme)
    }
  }, [snapshot, onThemeChange])
  if (!adapter || !snapshot)
    return (
      <div className="p10-panel" role="alert">
        Profile and Settings are DEMO only. No account API is connected and no mock fallback is used
        in REAL mode.
      </div>
    )
  const settings = section === 'security'
  const cancel = () => {
    onDirty(false)
    onThemeChange(savedTheme.current)
    navigate(settings ? { screen: 'P10Settings' } : { screen: 'P01' })
  }
  return (
    <>
      {snapshot.warning && (
        <div className="p-storage-warning" role="alert">
          {snapshot.warning}
        </div>
      )}
      <AccountSections section={section} theme={theme} navigate={navigate} />
      <span className="p10-desktop p10-account-badge">
        {settings ? 'Account settings' : 'My account · Purchasing'} · DEMO
      </span>
      <AccountPages
        key={`${section}-${revision}`}
        page={settings ? 'settings' : 'profile'}
        account={snapshot.account}
        theme={theme}
        onThemeChange={onThemeChange}
        onCancel={cancel}
        onDirty={onDirty}
        onSave={(value) => {
          try {
            const result = adapter.save(value)
            setSnapshot(result)
            savedTheme.current = value.theme
            onDirty(false)
            notify({
              kind: result.warning ? 'notice' : 'success',
              label: settings ? 'PURCHASING SETTINGS' : 'PURCHASING PROFILE',
              title: result.warning
                ? 'Changes kept for this session'
                : settings
                  ? 'Settings saved (demo)'
                  : 'Profile updated (demo)',
              message:
                result.warning ||
                'Your fictional account changes are saved in this browser only. No database or login credentials were changed.',
            })
          } catch {
            throw new Error(
              'Could not save demo account. Check your input and try again. No real account was changed.',
            )
          }
        }}
      />
      <div className="p10-desktop p10-reset">
        <button
          type="button"
          onClick={() =>
            notify({
              title: 'Reset demo profile and settings?',
              message:
                'This removes only this demo account’s profile, photo and saved theme from this browser. Login, purchasing drafts and messages are preserved.',
              primary: {
                label: 'Reset demo account',
                run: () => {
                  try {
                    const result = adapter.reset()
                    setSnapshot(result)
                    onDirty(false)
                    onThemeChange(result.account.theme)
                    setRevision((value) => value + 1)
                    notify({
                      title: 'Demo account reset',
                      message:
                        'The fictional account was reset. Login, drafts and messages were preserved.',
                    })
                  } catch {
                    notify({
                      kind: 'error',
                      title: 'Reset unavailable',
                      message:
                        'Browser storage could not remove the account. Your saved data was preserved.',
                    })
                  }
                },
              },
            })
          }
        >
          Reset demo profile and settings
        </button>
      </div>
    </>
  )
}
