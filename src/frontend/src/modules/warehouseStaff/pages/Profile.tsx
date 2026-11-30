import { useRef, useState } from 'react'
import {
  WarehouseStaffTitle,
  WarehouseStaffPanel,
} from '../components/WarehouseStaffChrome'
import { WarehouseConfirmModal } from '../components/WarehouseStaffPopups'
import { useWarehouseStaff, type WarehouseStaffProfile } from '../warehouseStaffStore'

const weeklyShiftRoster = [
  { day: 'Monday', shiftName: 'Day Shift', hours: '07:00 – 16:00', zone: 'Zone A · Fruits & Vegetables', duty: 'Inbound receiving & fresh produce check', status: 'Completed', pill: 'ws-pill--green' },
  { day: 'Tuesday', shiftName: 'Day Shift', hours: '07:00 – 16:00', zone: 'Zone D · Dairy & Chilled', duty: 'FEFO put-away & cold-chain batch checks', status: 'Completed', pill: 'ws-pill--green' },
  { day: 'Wednesday', shiftName: 'Day Shift', hours: '07:00 – 16:00', zone: 'Zone C · Grocery & Dry Products', duty: 'Branch order picking & dry stock staging', status: 'Completed', pill: 'ws-pill--green' },
  { day: 'Thursday', shiftName: 'Morning Peak', hours: '06:30 – 15:30', zone: 'Zone B · Meat & Seafood', duty: 'Cold storage monitoring & SOP checks', status: 'Completed', pill: 'ws-pill--green' },
  { day: 'Friday', shiftName: 'Day Shift', hours: '07:00 – 16:00', zone: 'Zone E & Dispatch Dock', duty: 'Weekly freezer cycle audit & dispatch QA', status: 'Completed', pill: 'ws-pill--green' },
  { day: 'Saturday', shiftName: 'Day Shift', hours: '07:00 – 16:00', zone: 'Zone A & Zone C', duty: 'Weekend replenishment & put-away', status: 'Active Today', pill: 'ws-pill--blue' },
  { day: 'Sunday', shiftName: 'Weekly Off', hours: 'Off Duty', zone: '—', duty: 'Rest day (on-call standby)', status: 'Off Duty', pill: 'ws-pill--amber' },
]

export function Profile() {
  const { profile, updateProfile } = useWarehouseStaff()
  const [draft, setDraft] = useState<WarehouseStaffProfile>(profile)
  const [successModalOpen, setSuccessModalOpen] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFieldChange = (key: keyof WarehouseStaffProfile, val: string) => {
    setDraft((prev) => ({ ...prev, [key]: val }))
  }

  function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      setErrorMessage('Image must be 5 MB or less.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handleFieldChange('photo', reader.result)
        setErrorMessage('')
      }
    }
    reader.readAsDataURL(file)
  }

  function handleSave() {
    if (!draft.firstName.trim() || !draft.lastName.trim() || !draft.email.includes('@')) {
      setErrorMessage('First name, last name and a valid email are required.')
      return
    }
    setErrorMessage('')
    updateProfile(draft)
    setSuccessModalOpen(true)
  }

  return (
    <>
      <WarehouseStaffTitle
        title="My Profile"
        description="Manage your personal information, contact details and warehouse staff identity."
      >
        <span className="ws-pill ws-pill--blue" style={{ fontSize: '12px' }}>
          {profile.employeeId} · Active
        </span>
      </WarehouseStaffTitle>

      {/* Profile Picture Panel */}
      <WarehouseStaffPanel
        title="Profile picture"
        description="Upload or update the image displayed on your warehouse account."
      >
        <div style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
          <div className="ws-avatar-circle" style={{ width: '68px', height: '68px', fontSize: '24px' }}>
            {draft.photo ? (
              <img src={draft.photo} alt={draft.displayName} />
            ) : (
              draft.firstName[0] + draft.lastName[0]
            )}
          </div>

          <div>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <input
                type="file"
                accept="image/png,image/jpeg"
                ref={fileInputRef}
                hidden
                onChange={handlePhotoUpload}
              />
              <button
                type="button"
                className="ws-btn-primary"
                onClick={() => fileInputRef.current?.click()}
              >
                Upload photo
              </button>
              <button
                type="button"
                className="ws-btn-secondary"
                onClick={() => handleFieldChange('photo', '')}
              >
                Remove photo
              </button>
            </div>
            <small style={{ display: 'block', color: 'var(--ws-muted)', marginTop: '8px' }}>
              JPG or PNG · Max 5 MB · Recommended 400 × 400 px
            </small>
          </div>
        </div>
        {errorMessage && (
          <p style={{ color: 'var(--ws-red)', fontSize: '12px', marginTop: '10px' }}>{errorMessage}</p>
        )}
      </WarehouseStaffPanel>

      {/* Personal Information Panel */}
      <WarehouseStaffPanel
        title="Personal information"
        description="Edit the personal details associated with your warehouse employee profile."
      >
        <div className="ws-form-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
          <label>
            First name *
            <input
              value={draft.firstName}
              onChange={(e) => handleFieldChange('firstName', e.target.value)}
            />
          </label>
          <label>
            Middle name
            <input
              value={draft.middleName}
              onChange={(e) => handleFieldChange('middleName', e.target.value)}
            />
          </label>
          <label>
            Last name *
            <input
              value={draft.lastName}
              onChange={(e) => handleFieldChange('lastName', e.target.value)}
            />
          </label>
          <label>
            Display name
            <input
              value={draft.displayName}
              onChange={(e) => handleFieldChange('displayName', e.target.value)}
            />
          </label>
          <label>
            Date of birth
            <input
              type="date"
              value={draft.birth}
              onChange={(e) => handleFieldChange('birth', e.target.value)}
            />
          </label>
          <label>
            NIC / National ID
            <input value={draft.nic} onChange={(e) => handleFieldChange('nic', e.target.value)} />
          </label>
          <label>
            Gender
            <input
              value={draft.gender}
              onChange={(e) => handleFieldChange('gender', e.target.value)}
            />
          </label>
          <label>
            Home town
            <input
              value={draft.homeTown}
              onChange={(e) => handleFieldChange('homeTown', e.target.value)}
            />
          </label>
          <label>
            Age
            <input value={draft.age} onChange={(e) => handleFieldChange('age', e.target.value)} />
          </label>
        </div>
      </WarehouseStaffPanel>

      {/* Contact & Address Panel */}
      <WarehouseStaffPanel
        title="Contact & address"
        description="Update your contact methods and residential location."
      >
        <div className="ws-form-grid">
          <label>
            Email address *
            <input
              type="email"
              value={draft.email}
              onChange={(e) => handleFieldChange('email', e.target.value)}
            />
          </label>
          <label>
            Mobile number *
            <input
              value={draft.mobile}
              onChange={(e) => handleFieldChange('mobile', e.target.value)}
            />
          </label>
          <label className="ws-col-full">
            Address line 1
            <input
              value={draft.address}
              onChange={(e) => handleFieldChange('address', e.target.value)}
            />
          </label>
          <label>
            City
            <input value={draft.city} onChange={(e) => handleFieldChange('city', e.target.value)} />
          </label>
          <label>
            Province
            <input
              value={draft.province}
              onChange={(e) => handleFieldChange('province', e.target.value)}
            />
          </label>
        </div>
      </WarehouseStaffPanel>

      {/* Employment Details Panel (Read-only) */}
      <WarehouseStaffPanel
        title="Employment & warehouse details"
        description="Official warehouse assignment recorded in system administration."
      >
        <div className="ws-form-grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
          <label>
            Job role
            <input readOnly value="Warehouse Staff" />
          </label>
          <label>
            Assigned Facility
            <input readOnly value={profile.facility} />
          </label>
          <label>
            Joined date
            <input readOnly value={profile.joinedDate} />
          </label>
          <label>
            Employee ID
            <input readOnly value={profile.employeeId} />
          </label>
          <label>
            Operational Shift
            <input readOnly value={profile.shift} />
          </label>
          <label>
            Assigned Zones
            <input readOnly value={profile.assignedZones} />
          </label>
          <label>
            Employment Type
            <input readOnly value="Full Time" />
          </label>
          <label>
            Account Status
            <input readOnly value="Active" />
          </label>
        </div>
      </WarehouseStaffPanel>

      {/* Weekly Shift Schedule Panel */}
      <WarehouseStaffPanel
        title="Weekly shift schedule"
        description={`Assigned weekly roster and zone coverage for ${profile.displayName} (${profile.shift}).`}
        extra={
          <span className="ws-pill ws-pill--blue">
            45 hrs / week · 6 Active Shifts
          </span>
        }
      >
        <div className="ws-table-container">
          <table className="ws-table">
            <thead>
              <tr>
                <th>Day</th>
                <th>Shift</th>
                <th>Working Hours</th>
                <th>Assigned Zone</th>
                <th>Primary Duty</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {weeklyShiftRoster.map((row) => (
                <tr key={row.day} className={row.status === 'Active Today' ? 'ws-shift-today-row' : undefined}>
                  <td><strong>{row.day}</strong></td>
                  <td>{row.shiftName}</td>
                  <td><strong>{row.hours}</strong></td>
                  <td>{row.zone}</td>
                  <td style={{ color: 'var(--ws-muted)' }}>{row.duty}</td>
                  <td>
                    <span className={`ws-pill ${row.pill}`}>{row.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </WarehouseStaffPanel>

      {/* Bottom Action Bar */}
      <div className="ws-bottom-bar">
        <div>
          <strong>Profile changes</strong>
          <p>Review your updates before saving to your warehouse profile.</p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            className="ws-btn-secondary"
            onClick={() => {
              setDraft(profile)
              setErrorMessage('')
            }}
          >
            Cancel
          </button>
          <button type="button" className="ws-btn-primary" onClick={handleSave}>
            Save Changes
          </button>
        </div>
      </div>

      {successModalOpen && (
        <WarehouseConfirmModal
          title="Profile saved!"
          badgeText="PROFILE SAVED"
          description="Your profile details have been saved to the browser-local warehouse session."
          summaryTitle="UPDATED PROFILE"
          details={
            <>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Display Name</span>
                <strong>{draft.displayName}</strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Email</span>
                <strong>{draft.email}</strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Facility</span>
                <strong>{profile.facility}</strong>
              </div>
            </>
          }
          backLabel="Back to Profile"
          onClose={() => setSuccessModalOpen(false)}
          tone="green"
        />
      )}
    </>
  )
}
