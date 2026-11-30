import { useState } from 'react'
import {
  WarehouseStaffTitle,
  WarehouseStaffPanel,
} from '../components/WarehouseStaffChrome'
import { WarehouseConfirmModal } from '../components/WarehouseStaffPopups'
import { useWarehouseStaff } from '../warehouseStaffStore'

export function Settings({
  theme,
  onThemeChange,
}: {
  theme: 'light' | 'dark'
  onThemeChange: (t: 'light' | 'dark') => void
}) {
  const { profile, updateProfile } = useWarehouseStaff()

  const [displayName, setDisplayName] = useState(profile.displayName)
  const [email, setEmail] = useState(profile.email)
  const [username, setUsername] = useState('demo.senuri')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const [feedbackModal, setFeedbackModal] = useState<{
    title: string
    badgeText: string
    description: string
    summaryTitle: string
    summaryBadge?: string
    details: React.ReactNode
    backLabel: string
    tone: 'green' | 'amber' | 'blue' | 'red'
    footNote?: string
  } | null>(null)

  function handleSaveSettings() {
    if (!displayName.trim() || !email.includes('@') || !username.trim()) {
      setErrorMessage('Please enter a valid display name, username, and email.')
      return
    }
    setErrorMessage('')
    updateProfile({
      ...profile,
      displayName,
      email,
    })

    setFeedbackModal({
      title: 'Settings saved successfully!',
      badgeText: 'SETTINGS SAVED',
      description: 'Your account preferences and profile display have been updated.',
      summaryTitle: 'SETTINGS SUMMARY',
      summaryBadge: 'Saved',
      details: (
        <>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Display Name</span>
            <strong>{displayName}</strong>
          </div>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Theme Appearance</span>
            <strong>{theme === 'light' ? 'Light Theme' : 'Dark Theme'}</strong>
          </div>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Notification Channel</span>
            <strong>Active</strong>
          </div>
        </>
      ),
      backLabel: 'Back to Settings',
      tone: 'green',
    })
  }

  function handleUpdatePassword() {
    if (!currentPassword) {
      setErrorMessage('Please enter your current password.')
      return
    }
    if (newPassword.length < 8) {
      setErrorMessage('New password must be at least 8 characters long.')
      return
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('New password and confirmation do not match.')
      return
    }
    setErrorMessage('')
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')

    setFeedbackModal({
      title: 'Password updated!',
      badgeText: 'PASSWORD UPDATED',
      description: 'Your account password has passed demonstration verification.',
      summaryTitle: 'SECURITY AUDIT',
      summaryBadge: 'Verified',
      details: (
        <>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Security Check</span>
            <strong>8+ Characters Verified</strong>
          </div>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Account</span>
            <strong>{username}</strong>
          </div>
        </>
      ),
      backLabel: 'Back to Settings',
      tone: 'green',
    })
  }

  return (
    <>
      <WarehouseStaffTitle
        title="Settings"
        description="Manage your warehouse account preferences, appearance and password security."
      >
        <span className="ws-pill ws-pill--blue">Account Settings</span>
      </WarehouseStaffTitle>

      {/* Account Info Panel */}
      <WarehouseStaffPanel
        title="Account information"
        description="Update your identity and warehouse account contact information."
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            padding: '14px 18px',
            background: 'var(--ws-tint)',
            borderRadius: '10px',
            marginBottom: '16px',
          }}
        >
          <div className="ws-avatar-circle" style={{ width: '48px', height: '48px', fontSize: '18px' }}>
            {profile.firstName[0] + profile.lastName[0]}
          </div>
          <div style={{ flex: 1 }}>
            <strong style={{ fontSize: '14px', display: 'block' }}>{profile.displayName}</strong>
            <small style={{ color: 'var(--ws-muted)' }}>
              Warehouse Staff · {profile.employeeId}
            </small>
          </div>
          <span className="ws-pill ws-pill--green">Active</span>
        </div>

        <div className="ws-form-grid">
          <label>
            Full name *
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </label>
          <label>
            Username *
            <input value={username} onChange={(e) => setUsername(e.target.value)} />
          </label>
          <label>
            Email address *
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            Account role
            <input readOnly value="Warehouse Staff" />
          </label>
        </div>
      </WarehouseStaffPanel>

      {/* Appearance & Theme (Figma 630:2561) */}
      <WarehouseStaffPanel
        title="Appearance & theme"
        description="Choose Light or Dark. Your theme changes instantly."
      >
        <div className="ws-theme-grid">
          <button
            type="button"
            className={`ws-theme-card-btn ${theme === 'light' ? 'selected' : ''}`}
            onClick={() => onThemeChange('light')}
          >
            <div className="ws-theme-preview-box">
              <span />
              <span />
            </div>
            <div className="ws-theme-label-row">
              <strong>Light</strong>
              <span>{theme === 'light' ? '◉' : '○'}</span>
            </div>
            <small>Bright, clean interface for daytime operations</small>
          </button>

          <button
            type="button"
            className={`ws-theme-card-btn ${theme === 'dark' ? 'selected' : ''}`}
            onClick={() => onThemeChange('dark')}
          >
            <div className="ws-theme-preview-box ws-theme-preview-box--dark">
              <span />
              <span />
            </div>
            <div className="ws-theme-label-row">
              <strong>Dark</strong>
              <span>{theme === 'dark' ? '◉' : '○'}</span>
            </div>
            <small>Easy on the eyes for night shifts and low light</small>
          </button>
        </div>
      </WarehouseStaffPanel>

      {/* Change Password Panel */}
      <WarehouseStaffPanel
        title="Change password"
        description="Keep your account secure by updating your password regularly."
      >
        <div className="ws-form-grid">
          <label>
            Current password
            <input
              type={showPassword ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current password"
            />
          </label>
          <label>
            New password
            <input
              type={showPassword ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 8 characters"
            />
          </label>
          <label className="ws-col-full">
            Confirm new password
            <input
              type={showPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
            />
          </label>
        </div>

        <button
          type="button"
          style={{
            background: 'none',
            border: 0,
            color: 'var(--ws-primary)',
            fontSize: '12px',
            marginTop: '10px',
            cursor: 'pointer',
            padding: 0,
          }}
          onClick={() => setShowPassword(!showPassword)}
        >
          {showPassword ? 'Hide passwords' : 'Show passwords'}
        </button>

        <div className="ws-info-box" style={{ marginTop: '14px' }}>
          <span>🔒</span>
          <div>
            <strong>Password requirements</strong>
            <p>At least 8 characters. Include numbers and special characters for optimal security.</p>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '16px' }}>
          <button type="button" className="ws-btn-primary" onClick={handleUpdatePassword}>
            Update Password
          </button>
        </div>
      </WarehouseStaffPanel>

      {errorMessage && (
        <p style={{ color: 'var(--ws-red)', fontSize: '13px', margin: '4px 0 0' }}>{errorMessage}</p>
      )}

      {/* Bottom bar */}
      <div className="ws-bottom-bar">
        <div>
          <strong>Preferences</strong>
          <p>Account details are saved with Save Changes. Theme changes apply immediately.</p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            className="ws-btn-secondary"
            onClick={() => {
              setDisplayName(profile.displayName)
              setEmail(profile.email)
              setErrorMessage('')
            }}
          >
            Cancel
          </button>
          <button type="button" className="ws-btn-primary" onClick={handleSaveSettings}>
            Save Changes
          </button>
        </div>
      </div>

      {feedbackModal && (
        <WarehouseConfirmModal
          title={feedbackModal.title}
          badgeText={feedbackModal.badgeText}
          description={feedbackModal.description}
          summaryTitle={feedbackModal.summaryTitle}
          details={feedbackModal.details}
          backLabel={feedbackModal.backLabel}
          onClose={() => setFeedbackModal(null)}
          tone={feedbackModal.tone}
        />
      )}
    </>
  )
}
