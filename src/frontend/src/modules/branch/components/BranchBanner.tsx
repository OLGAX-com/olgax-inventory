/** Branch identity banner shared across Figma pages without KPI cards. */
import { demoBranch } from '../data/demoBranch'
import { BranchHomeIcon, type BranchHomeIconName } from './BranchHomeIcon'
import '../styles/home.css'
const fields: { label: string; value: string; icon: BranchHomeIconName }[] = [
  { label: 'Location', value: demoBranch.address, icon: 'location' },
  { label: 'Phone', value: demoBranch.phone, icon: 'phone' },
  { label: 'Branch Manager', value: demoBranch.manager, icon: 'manager' },
  { label: 'Total Staff', value: demoBranch.staff, icon: 'staff' },
  { label: 'Opening Hours', value: demoBranch.openingHours, icon: 'clock' },
]
export function BranchBanner() {
  return (
    <section className="bm-branch-banner" aria-label="Moratuwa Branch information">
      <div className="bm-banner-photo-wrap">
        <BranchHomeIcon name="shield" size={15} className="bm-banner-shield" />
        <div className="bm-branch-photo" role="img" aria-label="Moratuwa Branch storefront">
          <img
            src="/branch-assets/moratuwa-branch.png"
            alt="Moratuwa Branch storefront"
            onError={(e) => {
              e.currentTarget.style.display = 'none'
            }}
          />
          <span className="bm-branch-photo-fallback">
            <span>AUREVIX</span>Moratuwa Branch
          </span>
        </div>
      </div>
      <div className="bm-branch-banner-detail">
        <div className="bm-branch-title">
          <h2>{demoBranch.name}</h2>
          <span className="bm-branch-active">{demoBranch.status}</span>
        </div>
        <div className="bm-branch-id">Branch ID: {demoBranch.code}</div>
        <div className="bm-branch-attributes">
          {fields.map((field) => (
            <div className="bm-branch-attribute" key={field.label}>
              <span className="bm-attribute-icon">
                <BranchHomeIcon name={field.icon} size={25} />
              </span>
              <span className="bm-attribute-copy">
                <strong>{field.label}</strong>
                <small>{field.value}</small>
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
