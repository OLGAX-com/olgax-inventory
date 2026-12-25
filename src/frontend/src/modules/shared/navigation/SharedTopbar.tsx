import { useEffect, useRef, useState, type ReactNode } from 'react'
import { PortalIcon } from './PortalIcon'
import './navigation.css'

export type PortalTheme = 'light' | 'dark'
export type PortalSearchResult = {
  id: string
  label: string
  detail?: string
  onSelect: () => void
}
export type PortalSearch = {
  value: string
  onChange: (value: string) => void
  label: string
  placeholder?: string
  disabled?: boolean
  unavailableReason?: string
  results?: readonly PortalSearchResult[]
  emptyMessage?: string
  shortcut?: 'k' | 's'
  className?: string
}
export type PortalAccountAction = { label: string; onClick: () => void }

type Props = {
  title: string
  subtitle?: string
  role: string
  username: string
  displayName?: string
  avatarUrl?: string
  accountDetail?: ReactNode
  theme: PortalTheme
  onThemeChange: (theme: PortalTheme) => void
  onLogout: () => void
  onMenuClick: () => void
  mobileOpen?: boolean
  search?: PortalSearch
  notifications?:
    | ReactNode
    | ((state: { accountOpen: boolean; closeAccount: () => void }) => ReactNode)
  accountActions?: readonly PortalAccountAction[]
  onAccountOpen?: () => void
  className?: string
  menuClassName?: string
  accountClassName?: string
  accountMenuClassName?: string
  themeClassName?: string
  themeLabel?: string
  accountLabel?: string
  profileButtonClassName?: string
}

/** Shared presentation only: search, notification and account data remain role-owned. */
export function SharedTopbar({
  title,
  subtitle,
  role,
  username,
  displayName,
  avatarUrl,
  accountDetail,
  theme,
  onThemeChange,
  onLogout,
  onMenuClick,
  mobileOpen,
  search,
  notifications,
  accountActions = [],
  onAccountOpen,
  className = '',
  menuClassName = '',
  accountClassName = '',
  accountMenuClassName = '',
  themeClassName = '',
  themeLabel,
  accountLabel = 'Account menu',
  profileButtonClassName = '',
}: Props) {
  const [accountOpen, setAccountOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const accountRef = useRef<HTMLDetailsElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const searchContainer = useRef<HTMLDivElement>(null)
  const shortcut = search?.shortcut ?? 'k'
  const canSearch = !!search && !search.disabled
  useEffect(() => {
    const clickOutside = (event: Event) => {
      const target = event.target as Node
      if (!accountRef.current?.contains(target)) setAccountOpen(false)
      if (!searchContainer.current?.contains(target)) setSearchOpen(false)
    }
    const keyboard = (event: KeyboardEvent) => {
      if (
        canSearch &&
        (event.ctrlKey || event.metaKey) &&
        (event.key.toLowerCase() === 'k' || event.key.toLowerCase() === shortcut)
      ) {
        event.preventDefault()
        searchRef.current?.focus()
      }
      if (event.key === 'Escape') {
        if (accountRef.current?.open) accountRef.current.querySelector('summary')?.focus()
        setAccountOpen(false)
        setSearchOpen(false)
      }
    }
    document.addEventListener('pointerdown', clickOutside)
    document.addEventListener('focusin', clickOutside)
    document.addEventListener('keydown', keyboard)
    return () => {
      document.removeEventListener('pointerdown', clickOutside)
      document.removeEventListener('focusin', clickOutside)
      document.removeEventListener('keydown', keyboard)
    }
  }, [canSearch, shortcut])
  const showResults = searchOpen && !!search?.value.trim() && search.results !== undefined
  return (
    <header className={`portal-topbar ${className}`}>
      <button
        type="button"
        className={`portal-icon-button portal-open-nav ${menuClassName}`}
        aria-label="Open navigation"
        aria-expanded={mobileOpen}
        aria-controls="portal-navigation"
        onClick={onMenuClick}
      >
        <PortalIcon name="menu" />
      </button>
      <div className="portal-workspace-title">
        <strong title={title}>{title}</strong>
        {subtitle && <small title={subtitle}>{subtitle}</small>}
      </div>
      {search && (
        <div className="portal-search-wrap" ref={searchContainer}>
          <label
            className={`portal-search ${search.className ?? ''}`}
            title={search.unavailableReason}
          >
            <PortalIcon name="search" size={18} />
            <input
              ref={searchRef}
              type="search"
              aria-label={search.label}
              value={search.value}
              disabled={search.disabled}
              placeholder={search.placeholder ?? 'Search workspace…'}
              onFocus={() => setSearchOpen(true)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown' && showResults && search.results?.length) {
                  event.preventDefault()
                  searchContainer.current
                    ?.querySelector<HTMLButtonElement>('.portal-search-results button')
                    ?.focus()
                }
                if (event.key === 'Enter' && showResults && search.results?.length === 1) {
                  event.preventDefault()
                  search.results[0].onSelect()
                  setSearchOpen(false)
                }
              }}
              onChange={(event) => {
                search.onChange(event.target.value)
                setSearchOpen(true)
              }}
            />
            {canSearch && <kbd>Ctrl+{shortcut.toUpperCase()}</kbd>}
          </label>
          {showResults && (
            <div className="portal-search-results">
              {search.results?.length ? (
                search.results.map((result) => (
                  <button
                    key={result.id}
                    type="button"
                    onClick={() => {
                      result.onSelect()
                      setSearchOpen(false)
                    }}
                  >
                    <span>{result.label}</span>
                    {result.detail && <small>{result.detail}</small>}
                  </button>
                ))
              ) : (
                <p>{search.emptyMessage ?? 'No matching pages.'}</p>
              )}
            </div>
          )}
        </div>
      )}
      <div className="portal-top-actions">
        {notifications && (
          <div className="portal-notifications">
            {typeof notifications === 'function'
              ? notifications({ accountOpen, closeAccount: () => setAccountOpen(false) })
              : notifications}
          </div>
        )}
        <button
          className={`portal-icon-button ${themeClassName}`}
          type="button"
          aria-label={themeLabel ?? `Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
          onClick={() => onThemeChange(theme === 'light' ? 'dark' : 'light')}
        >
          <PortalIcon name={theme === 'light' ? 'sun' : 'moon'} size={22} />
        </button>
        <details
          ref={accountRef}
          className={`portal-account ${accountClassName}`}
          open={accountOpen}
          onToggle={(event) => setAccountOpen(event.currentTarget.open)}
        >
          <summary
            className={`portal-profile-button ${profileButtonClassName}`}
            aria-label={accountLabel}
            aria-expanded={accountOpen}
            onClick={(event) => {
              event.preventDefault()
              if (!accountOpen) onAccountOpen?.()
              setAccountOpen(!accountOpen)
            }}
          >
            <span className="portal-avatar">
              {avatarUrl ? <img src={avatarUrl} alt="" /> : <PortalIcon name="profile" size={25} />}
            </span>
            <span
              className="portal-profile-copy"
              title={displayName && displayName !== username ? displayName : username}
            >
              <strong>{username}</strong>
              <small>{role}</small>
            </span>
            <PortalIcon name="chevron" size={15} />
          </summary>
          <div className={`portal-account-menu ${accountMenuClassName}`}>
            <div className="portal-account-identity">
              <strong>{username}</strong>
              <small>{role}</small>
              {accountDetail && <small>{accountDetail}</small>}
            </div>
            {accountActions.map((action) => (
              <button
                key={action.label}
                type="button"
                onClick={() => {
                  setAccountOpen(false)
                  action.onClick()
                }}
              >
                {action.label}
              </button>
            ))}
            <button
              type="button"
              data-portal-action="logout"
              onClick={() => {
                setAccountOpen(false)
                onLogout()
              }}
            >
              Logout
            </button>
          </div>
        </details>
      </div>
    </header>
  )
}
