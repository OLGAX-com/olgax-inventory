import { useState } from 'react'
import { WarehouseIcon, type WarehouseIconName } from './WarehouseIcons'
import type { WarehousePage } from '../data/warehouseDemo'

export const warehouseNavigation: { id: WarehousePage; label: string; icon: WarehouseIconName }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'inventory', label: 'Warehouse Inventory', icon: 'inventory' },
  { id: 'requests', label: 'Request', icon: 'request' },
  { id: 'adjustments', label: 'Stock Adjustments', icon: 'adjustments' },
  { id: 'locations', label: 'Storage Locations', icon: 'locations' },
  { id: 'exceptions', label: 'Exceptions', icon: 'exceptions' },
  { id: 'sop', label: 'SOP Audits', icon: 'sop' },
  { id: 'staff', label: 'Staff Details', icon: 'staff' },
  { id: 'history', label: 'History', icon: 'history' },
  { id: 'reports', label: 'Reports', icon: 'reports' },
  { id: 'profile', label: 'Profile', icon: 'profile' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
  { id: 'chat', label: 'Chat', icon: 'chat' },
]

export function WarehouseSidebar({
  activePage,
  onNavigate,
  onLogout,
  mobileOpen,
  onMobileClose,
}: {
  activePage: WarehousePage
  onNavigate: (p: WarehousePage) => void
  onLogout: () => void
  mobileOpen: boolean
  onMobileClose: () => void
}) {
  const [supportModalOpen, setSupportModalOpen] = useState(false)

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          className="wm-sidebar-backdrop"
          aria-label="Close sidebar drawer"
          onClick={onMobileClose}
        />
      )}

      <aside className={`wm-sidebar ${mobileOpen ? 'open' : ''}`}>
        {/* Brand Header */}
        <div className="wm-brand">
          <img src="/figma-assets/aurevix-logo.png" alt="AUREVIX Logo" className="wm-brand-logo" />
          <div className="wm-brand-copy">
            <strong>AUREVIX</strong>
            <small>INVENTORY MANAGEMENT</small>
          </div>
          <button
            type="button"
            className="wm-close-mobile-btn"
            onClick={onMobileClose}
            aria-label="Close menu"
          >
            ×
          </button>
        </div>

        {/* Navigation list */}
        <nav className="wm-nav" aria-label="Warehouse Manager Navigation">
          {warehouseNavigation.map((item) => {
            const isActive = activePage === item.id
            return (
              <button
                key={item.id}
                type="button"
                className={`wm-nav-item ${isActive ? 'active' : ''}`}
                onClick={() => {
                  onNavigate(item.id)
                  onMobileClose()
                }}
              >
                {isActive && <div className="wm-active-rail" />}
                <WarehouseIcon name={item.icon} size={18} className="wm-nav-icon" />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>

        {/* Bottom Support & Logout */}
        <div className="wm-sidebar-bottom">
          <div className="wm-support-card">
            <div className="wm-support-card-head">
              <WarehouseIcon name="help" size={17} />
              <span>Need Help?</span>
            </div>
            <p>Check documentation or contact operations support desk.</p>
            <button
              type="button"
              className="wm-support-btn"
              onClick={() => setSupportModalOpen(true)}
            >
              Get Support
            </button>
          </div>

          <button type="button" className="wm-logout-btn" onClick={onLogout}>
            <WarehouseIcon name="logout" size={18} />
            <span>Logout</span>
          </button>
        </div>

        {/* Support Modal */}
        {supportModalOpen && (
          <div
            className="wm-modal-scrim"
            role="presentation"
            onMouseDown={(e) => e.target === e.currentTarget && setSupportModalOpen(false)}
          >
            <div className="wm-modal-card" role="dialog" aria-label="Support & Documentation">
              <button
                type="button"
                className="wm-modal-close"
                onClick={() => setSupportModalOpen(false)}
                aria-label="Close"
              >
                ×
              </button>
              <div className="wm-modal-icon-badge">🎧</div>
              <h2>Warehouse Operations Support</h2>
              <p className="wm-modal-sub">
                Central Warehouse Helpdesk & Escalation Line (WH_001)
              </p>

              <div className="wm-support-details">
                <div className="wm-support-row">
                  <strong>IT Helpdesk:</strong> <span>support@aurevix.com</span>
                </div>
                <div className="wm-support-row">
                  <strong>Direct Line:</strong> <span>+94 11 555 0199 (Ext: 104)</span>
                </div>
                <div className="wm-support-row">
                  <strong>Duty Logistics Officer:</strong> <span>K. Perera (077 441 9922)</span>
                </div>
                <div className="wm-support-row">
                  <strong>Shift Hours:</strong> <span>24/7 Operations Control Center</span>
                </div>
              </div>

              <div className="wm-modal-btn-row">
                <button
                  type="button"
                  className="wm-btn wm-btn--primary"
                  onClick={() => setSupportModalOpen(false)}
                >
                  Close Window
                </button>
              </div>
            </div>
          </div>
        )}
      </aside>
    </>
  )
}
