import { branchDisplayName } from './branchDisplayName'
import { stockStatus } from '../services/branchRules'
import { pendingRequests } from '../real/managerRecords'
import { demoBranch } from '../data/demoBranch'
import { BranchHomeIcon, type BranchHomeIconName } from './BranchHomeIcon'
import type { Workspace } from '../real/branchApi'
import '../styles/home.css'

const demoFields: { label: string; value: string; icon: BranchHomeIconName }[] = [
  { label: 'Location', value: demoBranch.address, icon: 'location' },
  { label: 'Phone', value: demoBranch.phone, icon: 'phone' },
  { label: 'Branch Manager', value: demoBranch.manager, icon: 'manager' },
  { label: 'Total Staff', value: demoBranch.staff, icon: 'staff' },
  { label: 'Opening Hours', value: demoBranch.openingHours, icon: 'clock' },
]

/** The branch details at the top of every page. The summary adds the four stock numbers. */
export function BranchOverview({
  workspace,
  summary = true,
}: { workspace?: Workspace; summary?: boolean } = {}) {
  const manager =
    workspace?.members.find((x) => x.roles.includes('BranchManager'))?.name ?? 'Unavailable'
  const low = workspace?.stocks.filter((x) => stockStatus(x) === 'Low stock').length ?? 0
  const out = workspace?.stocks.filter((x) => stockStatus(x) === 'Out of stock').length ?? 0
  const pending = workspace ? pendingRequests(workspace) : 0
  const liveMetrics = workspace ? [workspace.stocks.length, low, out, pending] : []
  const liveFields = workspace
    ? [
        {
          label: 'Location',
          value: workspace.member.address || 'Not recorded',
          icon: 'location' as const,
        },
        { label: 'Phone', value: 'Unavailable', icon: 'phone' as const },
        { label: 'Branch Manager', value: manager, icon: 'manager' as const },
        { label: 'Total Staff', value: String(workspace.members.length), icon: 'staff' as const },
        { label: 'Opening Hours', value: 'Unavailable', icon: 'clock' as const },
      ]
    : demoFields
  const name = workspace ? branchDisplayName(workspace.member.name) : demoBranch.name
  const code = workspace?.member.code ?? demoBranch.code
  return (
    <>
      {summary && workspace ? (
        <section className="bm-dashboard-hero" aria-label={name + ' information'}>
          <div className="bm-dashboard-hero-copy">
            <span className="bm-dashboard-eyebrow">BRANCH WORKSPACE</span>
            <h1>{name}</h1>
            <div className="bm-dashboard-meta">Branch ID: {code}</div>
            <div className="bm-dashboard-details">
              {liveFields
                .filter((field) => field.value !== 'Unavailable')
                .map((field) => (
                  <div key={field.label} className="bm-dashboard-detail">
                    <span className="bm-dashboard-detail-icon">
                      <BranchHomeIcon name={field.icon} size={22} />
                    </span>
                    <div>
                      <span>{field.label}</span>
                      <strong>{field.value}</strong>
                    </div>
                  </div>
                ))}
            </div>
          </div>
          {name === 'Moratuwa Branch' && (
            <figure className="bm-dashboard-visual">
              <img
                src="/branch-assets/moratuwa-branch-illustration.webp"
                alt="Moratuwa Branch illustration"
              />
            </figure>
          )}
        </section>
      ) : (
        <section className="bm-branch-banner" aria-label={`${name} information`}>
          <div className="bm-banner-photo-wrap">
            <BranchHomeIcon name="shield" size={15} className="bm-banner-shield" />
            {!workspace ? (
              <div
                className="bm-branch-photo"
                role="img"
                aria-label="Branch storefront sample image"
              >
                <img
                  src="/branch-assets/moratuwa-branch.png"
                  alt="Branch storefront sample"
                  onError={(event) => {
                    event.currentTarget.style.display = 'none'
                  }}
                />
                <span className="bm-branch-photo-fallback">
                  <span>AUREVIX</span>
                  {name}
                </span>
              </div>
            ) : (
              <div className="bm-branch-photo bm-company-photo">
                <img src="/figma-assets/aurevix-logo.png" alt="AUREVIX" />
              </div>
            )}
          </div>
          <div className="bm-branch-banner-detail">
            <div className="bm-branch-title">
              {summary ? <h1>{name}</h1> : <h2>{name}</h2>}
              <span className="bm-branch-active">Active</span>
              {!workspace && summary && <span className="bm-branch-sample">DEMO DATA</span>}
            </div>
            <div className="bm-branch-id">Branch ID: {code}</div>
            <div className="bm-branch-attributes">
              {liveFields.map((field) => (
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
      )}
      {summary && (
        <section className="bm-kpi-grid" aria-label="Branch stock summary">
          {demoBranch.metrics.map((metric, index) => (
            <article className={`bm-kpi bm-kpi--${metric.tone}`} key={metric.id}>
              <h2>{metric.label}</h2>
              <span className="bm-kpi-value">{workspace ? liveMetrics[index] : metric.count}</span>
              <BranchHomeIcon name={metric.icon} size={35} className="bm-kpi-icon" />
              <div
                className={`bm-kpi-change ${workspace || metric.direction === 'up' ? 'bm-kpi-up' : 'bm-kpi-down'}`}
              >
                <strong>
                  {workspace
                    ? 'Live total'
                    : `${metric.direction === 'up' ? '↑' : '↓'} ${metric.change}`}
                </strong>
                <small>{workspace ? 'from branch records' : metric.note}</small>
              </div>
            </article>
          ))}
        </section>
      )}
    </>
  )
}
