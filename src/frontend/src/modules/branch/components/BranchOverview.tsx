/** Shared Figma Branch identity and KPI row for the Home and Inventory screens.
 * Uses the existing Home design CSS, metrics, and icon assets; does not alter HomePage.
 */
import { demoBranch } from '../data/demoBranch'
import { BranchHomeIcon, type BranchHomeIconName } from './BranchHomeIcon'
import '../home.css'

const fields: { label: string; value: string; icon: BranchHomeIconName }[] = [
  { label: 'Location', value: demoBranch.address, icon: 'location' },
  { label: 'Phone', value: demoBranch.phone, icon: 'phone' },
  { label: 'Branch Manager', value: demoBranch.manager, icon: 'manager' },
  { label: 'Total Staff', value: demoBranch.staff, icon: 'staff' },
  { label: 'Opening Hours', value: demoBranch.openingHours, icon: 'clock' },
]

export function BranchOverview() {
  return <>
    <section className="bm-branch-banner" aria-label="Moratuwa Branch information">
      <div className="bm-banner-photo-wrap">
        <BranchHomeIcon name="shield" size={15} className="bm-banner-shield" />
        <div className="bm-branch-photo" role="img" aria-label="Moratuwa Branch storefront photograph">
          <img src="/branch-assets/moratuwa-branch.png" alt="Moratuwa Branch storefront" onError={event => { event.currentTarget.style.display = 'none' }} />
          <span className="bm-branch-photo-fallback"><span>AUREVIX</span>Moratuwa Branch</span>
        </div>
      </div>
      <div className="bm-branch-banner-detail">
        <div className="bm-branch-title"><h1>{demoBranch.name}</h1><span className="bm-branch-active">{demoBranch.status}</span><span className="bm-branch-sample">DEMO DATA</span></div>
        <div className="bm-branch-id">Branch ID: {demoBranch.code}</div>
        <div className="bm-branch-attributes">
          {fields.map(field => <div className="bm-branch-attribute" key={field.label}>
            <span className="bm-attribute-icon"><BranchHomeIcon name={field.icon} size={25}/></span>
            <span className="bm-attribute-copy"><strong>{field.label}</strong><small>{field.value}</small></span>
          </div>)}
        </div>
      </div>
    </section>
    <section className="bm-kpi-grid" aria-label="Branch stock summary">
      {demoBranch.metrics.map(metric => <article className={`bm-kpi bm-kpi--${metric.tone}`} key={metric.id}>
        <h2>{metric.label}</h2>
        <span className="bm-kpi-value">{metric.count}</span>
        <BranchHomeIcon name={metric.icon} size={35} className="bm-kpi-icon" />
        <div className={`bm-kpi-change ${metric.direction === 'up' ? 'bm-kpi-up' : 'bm-kpi-down'}`}>
          <strong>{metric.direction === 'up' ? '↑' : '↓'} {metric.change}</strong><small>{metric.note}</small>
        </div>
      </article>)}
    </section>
  </>
}
