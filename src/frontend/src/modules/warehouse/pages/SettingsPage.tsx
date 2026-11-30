import { useState } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { useWarehouse } from '../data/warehouseStore'
import { WarehouseConfirmModal } from '../components/WarehousePopups'

export function SettingsPage({
  theme,
  onThemeChange,
}: {
  theme: 'light' | 'dark'
  onThemeChange: (t: 'light' | 'dark') => void
}) {
  const { profile, updateProfile } = useWarehouse()

  const [fullName, setFullName] = useState(profile.displayName || 'Sahiru Sheyan')
  const [username, setUsername] = useState('sahiru.sheyan')
  const [email, setEmail] = useState(profile.email || 'sahiru.sheyan@gmail.com')

  const [currPass, setCurrPass] = useState('')
  const [newPass, setNewPass] = useState('')
  const [confPass, setConfPass] = useState('')
  const [showCurr, setShowCurr] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showConf, setShowConf] = useState(false)
  const [passError, setPassError] = useState('')

  const [confirmModal, setConfirmModal] = useState<{ title: string; desc: string; badge: string } | null>(null)

  const handleSavePreferences = () => {
    updateProfile({ ...profile, displayName: fullName, email })
    setConfirmModal({
      title: 'Warehouse Settings Saved',
      desc: 'Account preferences and theme appearance have been saved for Central Warehouse (WH_001).',
      badge: 'Settings Updated',
    })
  }

  const handleUpdatePassword = (e: React.FormEvent) => {
    e.preventDefault()
    if (!currPass || newPass.length < 8 || newPass !== confPass) {
      setPassError('Please ensure current password is entered and new passwords match (min 8 chars).')
      return
    }
    setPassError('')
    setCurrPass('')
    setNewPass('')
    setConfPass('')
    setConfirmModal({
      title: 'Password Updated',
      desc: 'Your security password has been changed successfully.',
      badge: 'Security Verified',
    })
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <h2>Settings</h2>
          <p>Manage your account details, appearance and password security.</p>
        </div>
        <span className="wm-context-pill">Account settings</span>
      </div>

      {/* 1. Account Information (Figma 683:2667) */}
      <section className="wm-card">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Account information</h3>
          <p>Update your identity and account contact information.</p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '12px', borderBottom: '1px solid var(--wm-border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div className="wm-avatar-circle" style={{ width: '52px', height: '52px', fontSize: '16px' }}>SS</div>
            <div>
              <strong style={{ fontSize: '15px' }}>{fullName}</strong>
              <small className="wm-d-block wm-td-muted">Warehouse Manager • WM-001</small>
            </div>
          </div>
          <span className="wm-status-pill wm-status-pill--approved">Active</span>
        </div>

        <div className="wm-form-grid-2">
          <div className="wm-field">
            <label>Full name *</label>
            <input className="wm-input" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="wm-field">
            <label>Username *</label>
            <input className="wm-input" value={username} onChange={(e) => setUsername(e.target.value)} />
          </div>
          <div className="wm-field">
            <label>Email address *</label>
            <input className="wm-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="wm-field">
            <label>Account role</label>
            <input className="wm-input wm-input--disabled" value="Warehouse Manager" readOnly />
          </div>
        </div>
      </section>

      {/* 2. Appearance & Theme */}
      <section className="wm-card">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Appearance & theme</h3>
          <p>Choose how AUREVIX looks on your device.</p>
        </div>

        <div className="wm-theme-choice-grid">
          <button
            type="button"
            className={`wm-theme-card ${theme === 'light' ? 'active' : ''}`}
            onClick={() => onThemeChange('light')}
          >
            <div className="wm-theme-mockup wm-theme-mockup--light">
              <div className="wm-theme-mockup-side" />
              <div className="wm-theme-mockup-main">
                <div className="wm-theme-mockup-bar" />
                <div className="wm-theme-mockup-cards">
                  <div className="wm-theme-mockup-card"><div className="wm-theme-mockup-line" /></div>
                  <div className="wm-theme-mockup-card"><div className="wm-theme-mockup-line" /></div>
                </div>
              </div>
            </div>
            <div className="wm-theme-card-foot">
              <div>
                <strong>Light</strong>
                <small>Bright, clean interface</small>
              </div>
              <span className="wm-radio-dot" />
            </div>
          </button>

          <button
            type="button"
            className={`wm-theme-card ${theme === 'dark' ? 'active' : ''}`}
            onClick={() => onThemeChange('dark')}
          >
            <div className="wm-theme-mockup wm-theme-mockup--dark">
              <div className="wm-theme-mockup-side" />
              <div className="wm-theme-mockup-main">
                <div className="wm-theme-mockup-bar" />
                <div className="wm-theme-mockup-cards">
                  <div className="wm-theme-mockup-card"><div className="wm-theme-mockup-line" /></div>
                  <div className="wm-theme-mockup-card"><div className="wm-theme-mockup-line" /></div>
                </div>
              </div>
            </div>
            <div className="wm-theme-card-foot">
              <div>
                <strong>Dark</strong>
                <small>Easy on the eyes at night</small>
              </div>
              <span className="wm-radio-dot" />
            </div>
          </button>
        </div>
      </section>

      {/* 3. Change Password */}
      <section className="wm-card">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Change password</h3>
          <p>Keep your account secure by updating your password regularly.</p>
        </div>

        <form onSubmit={handleUpdatePassword} className="wm-form-vertical">
          <div className="wm-form-grid-2">
            <div className="wm-field">
              <label>Current password</label>
              <div className="wm-password-input-box">
                <input
                  type={showCurr ? 'text' : 'password'}
                  className="wm-input"
                  placeholder="Enter current password"
                  value={currPass}
                  onChange={(e) => setCurrPass(e.target.value)}
                />
                <button type="button" className="wm-password-toggle" onClick={() => setShowCurr((v) => !v)}>
                  {showCurr ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <div className="wm-field">
              <label>New password</label>
              <div className="wm-password-input-box">
                <input
                  type={showNew ? 'text' : 'password'}
                  className="wm-input"
                  placeholder="Create a new password"
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                />
                <button type="button" className="wm-password-toggle" onClick={() => setShowNew((v) => !v)}>
                  {showNew ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <div className="wm-field">
              <label>Confirm new password</label>
              <div className="wm-password-input-box">
                <input
                  type={showConf ? 'text' : 'password'}
                  className="wm-input"
                  placeholder="Re-enter new password"
                  value={confPass}
                  onChange={(e) => setConfPass(e.target.value)}
                />
                <button type="button" className="wm-password-toggle" onClick={() => setShowConf((v) => !v)}>
                  {showConf ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <div className="wm-callout-box" style={{ justifyContent: 'center' }}>
              <strong style={{ fontSize: '12px' }}>Password requirements</strong>
              <span className="wm-td-muted">At least 8 characters • uppercase & lowercase • Include a number and a special character</span>
            </div>
          </div>

          {passError && <p className="wm-text-red" style={{ fontSize: '12px', fontWeight: 600 }}>{passError}</p>}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '10px', borderTop: '1px solid var(--wm-border)', flexWrap: 'wrap', gap: '10px' }}>
            <span className="wm-td-muted">For your security, we never display your existing password.</span>
            <button type="submit" className="wm-btn wm-btn--primary">Update Password</button>
          </div>
        </form>
      </section>

      {/* 4. Preferences Save Bar */}
      <div className="wm-action-bar-card">
        <div>
          <strong>Preferences</strong>
          <small>Changes to your account or theme are applied after saving.</small>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            className="wm-btn wm-btn--outline"
            onClick={() => {
              setFullName(profile.displayName)
              setEmail(profile.email)
            }}
          >
            Cancel
          </button>
          <button type="button" className="wm-btn wm-btn--primary" onClick={handleSavePreferences}>
            Save Changes
          </button>
        </div>
      </div>

      {confirmModal && (
        <WarehouseConfirmModal
          title={confirmModal.title}
          description={confirmModal.desc}
          badgeText={confirmModal.badge}
          backLabel="Done"
          onClose={() => setConfirmModal(null)}
        />
      )}
    </div>
  )
}
