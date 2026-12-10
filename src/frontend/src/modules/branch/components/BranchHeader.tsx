import { useEffect, useRef, useState } from 'react'
import { BranchIcon } from './BranchIcon'
import { BranchNotifications } from './BranchNotifications'
import { branchNavigation, type BranchPage } from './branchNavigation'

type Theme = 'light' | 'dark'
export function BranchHeader({ username, theme, onThemeChange, onLogout, onNavigate, onMenuClick, branchName, notifications }: {
  branchName?: string
  notifications?: React.ReactNode
  username: string
  theme: Theme
  onThemeChange: (next: Theme) => void
  onLogout: () => void
  onNavigate: (page: BranchPage) => void
  onMenuClick: () => void
}) {
  const [search, setSearch] = useState('')
  const [showProfile, setShowProfile] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault(); searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onShortcut)
    return () => window.removeEventListener('keydown', onShortcut)
  }, [])
  const matches = search.trim() ? branchNavigation.filter(page => page.label.toLowerCase().includes(search.trim().toLowerCase())) : []
  return <header className="bm-header">
    <button type="button" className="bm-header-menu" onClick={onMenuClick} aria-label="Open navigation"><BranchIcon name="menu"/></button>
    <div className="bm-workspace-title"><strong>{branchName ?? 'Moratuwa Branch'}</strong><span>Multi-branch inventory management</span></div>
    <div className="bm-header-search-wrap">
      <label className="bm-header-search"><BranchIcon name="search" size={18}/>
        <input ref={searchRef} type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search items, transactions, or anything..." aria-label="Search branch pages"/>
        <kbd>Ctrl+K</kbd>
      </label>
      {matches.length > 0 && <div className="bm-search-results">{matches.map(page => <button type="button" key={page.id} onClick={() => {onNavigate(page.id);setSearch('')}}>{page.label}</button>)}</div>}
      {search.trim() && !matches.length && <div className="bm-search-results bm-no-results">No matching pages — item search is coming in a later step.</div>}
    </div>
    <div className="bm-header-actions">
      {notifications ?? <BranchNotifications username={username} theme={theme} onOpen={() => setShowProfile(false)} closeWhen={showProfile}/>}
      <button type="button" className="bm-icon-button" aria-label={`Switch to ${theme==='light'?'dark':'light'} theme`} onClick={() => onThemeChange(theme==='light'?'dark':'light')}><BranchIcon name={theme==='light'?'sun':'moon'} size={22}/></button>
      <div className="bm-action-anchor">
        <button type="button" className="bm-profile-button" aria-expanded={showProfile} onClick={() => {setShowProfile(v=>!v)}}>
          <span className="bm-avatar" aria-hidden="true"><BranchIcon name="profile" size={26}/></span>
          <span className="bm-profile-text"><strong>{username}</strong><small>Branch Manager</small></span>
          <BranchIcon name="chevron" size={17}/>
        </button>
        {showProfile && <div className="bm-popover bm-profile-popover"><strong>{username}</strong><small>{branchName ? 'Branch Manager' : 'Demo Branch Manager'}</small><button onClick={()=>{setShowProfile(false);onNavigate('profile')}}>View Profile</button><button onClick={onLogout}>Logout</button></div>}
      </div>
    </div>
  </header>
}
