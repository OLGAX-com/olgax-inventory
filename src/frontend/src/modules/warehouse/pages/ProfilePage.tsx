import { useState } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse } from '../data/warehouseDemo'
import { WarehouseConfirmModal } from '../components/WarehousePopups'

export function ProfilePage() {
  const { profile, updateProfile } = useWarehouse()

  const [displayName, setDisplayName] = useState(profile.displayName)
  const [phone, setPhone] = useState(profile.phone)
  const [email, setEmail] = useState(profile.email)
  const [address, setAddress] = useState(profile.address)
  const [savedModal, setSavedModal] = useState(false)

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    updateProfile({
      ...profile,
      displayName,
      phone,
      email,
      address,
    })
    setSavedModal(true)
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <h2>Warehouse Manager Profile</h2>
          <p>Personnel credentials, facility assignment and administrative profile details.</p>
        </div>
      </div>

      <div className="wm-profile-layout">
        {/* Profile Card */}
        <div className="wm-profile-sidebar-card">
          <div className="wm-avatar-circle wm-avatar-circle--lg">
            <span>SS</span>
          </div>
          <h3>{profile.displayName}</h3>
          <p className="wm-profile-role">{profile.role}</p>
          <span className="wm-badge-facility">{profile.facilityCode}</span>

          <div className="wm-profile-meta-list">
            <div className="wm-profile-meta-row">
              <WarehouseIcon name="shield" size={16} />
              <span>Employee ID: {profile.employeeId}</span>
            </div>
            <div className="wm-profile-meta-row">
              <WarehouseIcon name="locations" size={16} />
              <span>{profile.facility}</span>
            </div>
            <div className="wm-profile-meta-row">
              <WarehouseIcon name="clock" size={16} />
              <span>{profile.shiftHours}</span>
            </div>
          </div>
        </div>

        {/* Profile Edit Form */}
        <div className="wm-profile-form-card">
          <form onSubmit={handleSave} className="wm-form-vertical">
            <h3>Personal & Contact Information</h3>

            <div className="wm-form-row-2">
              <label className="wm-label">
                DISPLAY NAME
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="wm-input"
                  required
                />
              </label>

              <label className="wm-label">
                FACILITY ROLE
                <input type="text" value={profile.role} disabled className="wm-input wm-input--disabled" />
              </label>
            </div>

            <div className="wm-form-row-2">
              <label className="wm-label">
                CONTACT EMAIL
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="wm-input"
                  required
                />
              </label>

              <label className="wm-label">
                OFFICE / MOBILE PHONE
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="wm-input"
                  required
                />
              </label>
            </div>

            <label className="wm-label">
              FACILITY ADDRESS
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="wm-input"
              />
            </label>

            <div className="wm-profile-security-box">
              <h4>Security & Credentials</h4>
              <p>Biometric authentication and SSO security key are enabled for your account.</p>
              <div className="wm-security-status-row">
                <span className="wm-status-pill wm-status-pill--active">✓ Biometrics Active</span>
                <span className="wm-status-pill wm-status-pill--blue">2FA Verified</span>
                <small className="wm-td-muted">Joined {profile.joinedDate}</small>
              </div>
            </div>

            <div className="wm-form-actions">
              <button type="submit" className="wm-btn wm-btn--primary">
                Save Profile Changes
              </button>
            </div>
          </form>
        </div>
      </div>

      {savedModal && (
        <WarehouseConfirmModal
          title="Profile Saved"
          description="Your warehouse manager details have been updated and synced with central credentials."
          badgeText="Profile Updated"
          backLabel="Done"
          onClose={() => setSavedModal(false)}
        />
      )}
    </div>
  )
}
