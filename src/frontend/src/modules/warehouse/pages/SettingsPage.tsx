import { useState } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { WarehouseConfirmModal } from '../components/WarehousePopups'

export function SettingsPage({
  theme,
  onThemeChange,
}: {
  theme: 'light' | 'dark'
  onThemeChange: (t: 'light' | 'dark') => void
}) {
  const [lowStockThreshold, setLowStockThreshold] = useState('20')
  const [quarantineWindow, setQuarantineWindow] = useState('48')
  const [autoDispatch, setAutoDispatch] = useState(true)
  const [soundAlerts, setSoundAlerts] = useState(true)

  // Password fields
  const [currPass, setCurrPass] = useState('')
  const [newPass, setNewPass] = useState('')
  const [confPass, setConfPass] = useState('')

  const [confirmModal, setConfirmModal] = useState<{ title: string; desc: string; badge: string } | null>(null)

  const handleSaveOperational = (e: React.FormEvent) => {
    e.preventDefault()
    setConfirmModal({
      title: 'Warehouse Settings Saved',
      desc: 'Operational thresholds and alert parameters successfully applied to Central Warehouse (WH_001).',
      badge: 'Settings Updated',
    })
  }

  const handleUpdatePassword = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newPass || newPass !== confPass) {
      alert('Passwords do not match.')
      return
    }
    setCurrPass('')
    setNewPass('')
    setConfPass('')
    setConfirmModal({
      title: 'Password Updated',
      desc: 'Your security password has been changed successfully. Next login will require updated credentials.',
      badge: 'Security Verified',
    })
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <h2>Warehouse Settings & Preferences</h2>
          <p>Operational thresholds, dark/light theme display and security management.</p>
        </div>
      </div>

      <div className="wm-settings-grid">
        {/* Card 1: Theme & Display */}
        <div className="wm-section-box">
          <div className="wm-section-head">
            <div>
              <h3>Display & Theme Appearance</h3>
              <p>Choose your workspace visual mode or sync with system preferences.</p>
            </div>
          </div>

          <div className="wm-theme-toggle-row">
            <button
              type="button"
              className={`wm-theme-choice-card ${theme === 'light' ? 'active' : ''}`}
              onClick={() => onThemeChange('light')}
            >
              <div className="wm-theme-preview wm-theme-preview--light">
                <WarehouseIcon name="sun" size={24} />
              </div>
              <strong>Light Mode</strong>
              <small>Optimized for daytime office and bright warehouse floor.</small>
            </button>

            <button
              type="button"
              className={`wm-theme-choice-card ${theme === 'dark' ? 'active' : ''}`}
              onClick={() => onThemeChange('dark')}
            >
              <div className="wm-theme-preview wm-theme-preview--dark">
                <WarehouseIcon name="moon" size={24} />
              </div>
              <strong>Dark Mode</strong>
              <small>Figma dark palette (#0b1220) for night shifts and low light.</small>
            </button>
          </div>
        </div>

        {/* Card 2: Operational Controls */}
        <div className="wm-section-box">
          <div className="wm-section-head">
            <div>
              <h3>Operational Rules & Thresholds</h3>
              <p>Configure automated flags and notification rules across WH_001.</p>
            </div>
          </div>

          <form onSubmit={handleSaveOperational} className="wm-form-vertical">
            <div className="wm-form-row-2">
              <label className="wm-label">
                LOW STOCK ALERT THRESHOLD (% OF CAPACITY)
                <input
                  type="number"
                  min="5"
                  max="50"
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(e.target.value)}
                  className="wm-input"
                />
              </label>

              <label className="wm-label">
                QUARANTINE EXPIRY WINDOW (HOURS)
                <input
                  type="number"
                  min="12"
                  max="120"
                  value={quarantineWindow}
                  onChange={(e) => setQuarantineWindow(e.target.value)}
                  className="wm-input"
                />
              </label>
            </div>

            <div className="wm-checkbox-row">
              <label className="wm-checkbox-label">
                <input
                  type="checkbox"
                  checked={autoDispatch}
                  onChange={(e) => setAutoDispatch(e.target.checked)}
                />
                <span>Auto-generate Waybills upon branch request manager approval</span>
              </label>

              <label className="wm-checkbox-label">
                <input
                  type="checkbox"
                  checked={soundAlerts}
                  onChange={(e) => setSoundAlerts(e.target.checked)}
                />
                <span>Audible buzzer notification on critical temperature and damage exceptions</span>
              </label>
            </div>

            <div className="wm-form-actions">
              <button type="submit" className="wm-btn wm-btn--primary">
                Save Operational Rules
              </button>
            </div>
          </form>
        </div>

        {/* Card 3: Security & Password */}
        <div className="wm-section-box">
          <div className="wm-section-head">
            <div>
              <h3>Update Security Password</h3>
              <p>Protect your manager approval authority with a strong authentication credential.</p>
            </div>
          </div>

          <form onSubmit={handleUpdatePassword} className="wm-form-vertical">
            <label className="wm-label">
              CURRENT PASSWORD *
              <input
                type="password"
                placeholder="Enter current password..."
                value={currPass}
                onChange={(e) => setCurrPass(e.target.value)}
                className="wm-input"
                required
              />
            </label>

            <div className="wm-form-row-2">
              <label className="wm-label">
                NEW PASSWORD *
                <input
                  type="password"
                  placeholder="Min 8 characters..."
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  className="wm-input"
                  required
                />
              </label>

              <label className="wm-label">
                CONFIRM NEW PASSWORD *
                <input
                  type="password"
                  placeholder="Re-enter new password..."
                  value={confPass}
                  onChange={(e) => setConfPass(e.target.value)}
                  className="wm-input"
                  required
                />
              </label>
            </div>

            <div className="wm-form-actions">
              <button type="submit" className="wm-btn wm-btn--primary">
                Update Manager Password
              </button>
            </div>
          </form>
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
