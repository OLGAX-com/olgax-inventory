import { useRef, useState } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { useWarehouse } from '../data/warehouseStore'
import { WarehouseConfirmModal } from '../components/WarehousePopups'

export function ProfilePage() {
  const { profile, updateProfile } = useWarehouse()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const nameParts = (profile.displayName || 'Sahiru Sheyan').split(' ')
  const [firstName, setFirstName] = useState(nameParts[0] || 'Sahiru')
  const [middleName, setMiddleName] = useState('Muthumala')
  const [lastName, setLastName] = useState(nameParts.slice(1).join(' ') || 'Sheyan')
  const [displayName, setDisplayName] = useState(profile.displayName)
  const [dob, setDob] = useState('')
  const [nic, setNic] = useState('200306200513')
  const [gender, setGender] = useState('Male')
  const [homeTown, setHomeTown] = useState('Galle')
  const [age, setAge] = useState('23')

  const [email, setEmail] = useState(profile.email)
  const [phone, setPhone] = useState(profile.phone || '0761798561')
  const [address, setAddress] = useState(profile.address || '278/2, Angulugaha, Imaduwa')
  const [city, setCity] = useState('Galle')
  const [province, setProvince] = useState('Southern province')

  const [savedModal, setSavedModal] = useState(false)

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    updateProfile({
      ...profile,
      displayName: displayName.trim() || `${firstName} ${lastName}`,
      phone,
      email,
      address,
    })
    setSavedModal(true)
  }

  const handleReset = () => {
    setDisplayName(profile.displayName)
    setEmail(profile.email)
    setPhone(profile.phone)
    setAddress(profile.address)
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <h2>My Profile</h2>
          <p>Manage your warehouse manager profile, contact details and account information.</p>
        </div>
        <span className="wm-context-pill">My account • WM-001</span>
      </div>

      <form onSubmit={handleSave} className="wm-page" style={{ gap: '20px' }}>
        {/* 1. Profile Picture Card */}
        <section className="wm-card">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Profile picture</h3>
            <p>Upload or update the image shown on your profile.</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px', flexWrap: 'wrap' }}>
            <div className="wm-avatar-circle wm-avatar-circle--lg" style={{ overflow: 'hidden' }}>
              {profile.photo ? (
                <img
                  src={profile.photo}
                  alt={profile.displayName}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                'SS'
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (!file) return
                const reader = new FileReader()
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    updateProfile({ ...profile, photo: reader.result })
                  }
                }
                reader.readAsDataURL(file)
              }}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="wm-btn wm-btn--primary wm-btn--sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Upload photo
                </button>
                <button
                  type="button"
                  className="wm-btn wm-btn--outline wm-btn--sm"
                  onClick={() => updateProfile({ ...profile, photo: '' })}
                >
                  Remove photo
                </button>
              </div>
              <small className="wm-td-muted">JPG or PNG • Max 5 MB • Recommended 400 × 400 px</small>
            </div>
          </div>
        </section>

        {/* 2. Personal Information */}
        <section className="wm-card">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Personal information</h3>
            <p>Edit the name and personal details on your profile.</p>
          </div>
          <div className="wm-form-grid-3">
            <div className="wm-field">
              <label>First name *</label>
              <input className="wm-input" value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
            </div>
            <div className="wm-field">
              <label>Middle name</label>
              <input className="wm-input" value={middleName} onChange={(e) => setMiddleName(e.target.value)} />
            </div>
            <div className="wm-field">
              <label>Last name *</label>
              <input className="wm-input" value={lastName} onChange={(e) => setLastName(e.target.value)} required />
            </div>
            <div className="wm-field">
              <label>Display name</label>
              <input className="wm-input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>
            <div className="wm-field">
              <label>Date of birth</label>
              <input className="wm-input" type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
            </div>
            <div className="wm-field">
              <label>NIC / National ID</label>
              <input className="wm-input" value={nic} onChange={(e) => setNic(e.target.value)} />
            </div>
            <div className="wm-field">
              <label>Gender</label>
              <input className="wm-input" value={gender} onChange={(e) => setGender(e.target.value)} />
            </div>
            <div className="wm-field">
              <label>Home town</label>
              <input className="wm-input" value={homeTown} onChange={(e) => setHomeTown(e.target.value)} />
            </div>
            <div className="wm-field">
              <label>Age</label>
              <input className="wm-input" value={age} onChange={(e) => setAge(e.target.value)} />
            </div>
          </div>
        </section>

        {/* 3. Contact & Address */}
        <section className="wm-card">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Contact & address</h3>
            <p>Update your preferred contact methods and address.</p>
          </div>
          <div className="wm-form-grid-2">
            <div className="wm-field">
              <label>Email address *</label>
              <input className="wm-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="wm-field">
              <label>Mobile number *</label>
              <input className="wm-input" value={phone} onChange={(e) => setPhone(e.target.value)} required />
            </div>
          </div>
          <div className="wm-form-grid-3">
            <div className="wm-field">
              <label>Address line 1</label>
              <input className="wm-input" value={address} onChange={(e) => setAddress(e.target.value)} />
            </div>
            <div className="wm-field">
              <label>City</label>
              <input className="wm-input" value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div className="wm-field">
              <label>Province</label>
              <input className="wm-input" value={province} onChange={(e) => setProvince(e.target.value)} />
            </div>
          </div>
        </section>

        {/* 4. Employment & Account Details */}
        <section className="wm-card">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Employment & account details</h3>
            <p>Current warehouse assignment is shown for reference. HR-controlled fields may need approval.</p>
          </div>
          <div className="wm-form-grid-4">
            <div className="wm-field">
              <label>Job role</label>
              <input className="wm-input wm-input--disabled" value={profile.role} readOnly />
            </div>
            <div className="wm-field">
              <label>Warehouse</label>
              <input className="wm-input wm-input--disabled" value="Central Warehouse • WH_001" readOnly />
            </div>
            <div className="wm-field">
              <label>Joined date</label>
              <input className="wm-input wm-input--disabled" value="15 Mar 2024" readOnly />
            </div>
            <div className="wm-field">
              <label>Experience</label>
              <input className="wm-input wm-input--disabled" value="2 years & 7 months" readOnly />
            </div>
            <div className="wm-field">
              <label>Employment type</label>
              <input className="wm-input wm-input--disabled" value="Full time" readOnly />
            </div>
            <div className="wm-field">
              <label>Employee ID</label>
              <input className="wm-input wm-input--disabled" value="WM-001" readOnly />
            </div>
            <div className="wm-field">
              <label>Monthly salary</label>
              <input className="wm-input wm-input--disabled" value="LKR 80 000" readOnly />
            </div>
            <div className="wm-field">
              <label>Account status</label>
              <input className="wm-input wm-input--disabled wm-text-teal" value="Active" readOnly />
            </div>
          </div>
        </section>

        {/* 5. Bottom Save Action Bar */}
        <div className="wm-action-bar-card">
          <div>
            <strong>You have unsaved changes</strong>
            <small>Review your updates before saving to your profile.</small>
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="button" className="wm-btn wm-btn--outline" onClick={handleReset}>
              Cancel
            </button>
            <button type="submit" className="wm-btn wm-btn--primary">
              Save Changes
            </button>
          </div>
        </div>
      </form>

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
