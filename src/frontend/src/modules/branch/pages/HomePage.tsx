import { pendingRequests } from '../real/managerRecords'
import type { Workspace } from '../real/branchApi'
import { demoBranch } from '../data/demoBranch'
import { BranchHomeIcon, type BranchHomeIconName } from '../components/BranchHomeIcon'
import { branchDisplayName } from '../components/branchDisplayName'
import { BranchOverview } from '../components/BranchOverview'
import { Panel, Status } from './Shared'
import { InventoryTrendChart } from '../components/InventoryTrendChart'
import type { BranchPage } from '../components/branchNavigation'
import '../styles/home.css'
import '../styles/home-dashboard.css'

const quickActions: {id: BranchPage;title:string;description:string;icon:BranchHomeIconName;tone:string}[]=[
  {id:'inventory',title:'Replenish low stock',description:'Milk · only 2 units left',icon:'replenish',tone:'amber'},
  {id:'requests',title:'Track warehouse requests',description:'7 branch requests pending',icon:'requests',tone:'blue'},
  {id:'exceptions',title:'Review stock exceptions',description:'3 damaged items need action',icon:'exceptions',tone:'red'},
]

export function HomePage({onNavigate,workspace}: {workspace?:Workspace;onNavigate?:(page:BranchPage)=>void}) {
  const go=(page:BranchPage)=>onNavigate?.(page)
  const branch = workspace?.member ?? demoBranch
  const name = branchDisplayName(branch.name)
  const isMoratuwa = name.trim().toLowerCase() === 'moratuwa branch'
  const branchFields: {label:string;value:string;icon:BranchHomeIconName}[] = [
    {label:'Location',value:workspace ? workspace.member.address || 'Not recorded' : demoBranch.address,icon:'location'},
    {label:'Branch Manager',value:workspace ? workspace.members.find(member=>member.roles.includes('BranchManager'))?.name || 'Unavailable' : demoBranch.manager,icon:'manager'},
    {label:'Total Staff',value:workspace ? String(workspace.members.length) : demoBranch.staff,icon:'staff'},
    ...(!workspace ? [{label:'Phone',value:demoBranch.phone,icon:'phone' as const},{label:'Opening Hours',value:demoBranch.openingHours,icon:'clock' as const}] : []),
  ]
  const low = workspace?.stocks.filter(s=>s.quantity>0 && s.quantity<=s.threshold).length ?? 0
  const out = workspace?.stocks.filter(s=>s.quantity===0).length ?? 0
  const pending = workspace ? pendingRequests(workspace) : 0
  const exceptions = workspace?.entries.filter(e=>['Damage','Expiry','Near expiry'].includes(e.kind)&&e.status==='Pending').length ?? 3
  return <div className="bm-home bm-home--dashboard" aria-label="Branch Manager Home Dashboard">
    <section className="bm-dashboard-hero" aria-label={`${name} information`}>
      <div className="bm-dashboard-hero-copy">
        <div className="bm-dashboard-eyebrow">BRANCH MANAGEMENT <span>·</span> {workspace ? 'WORKSPACE' : 'DEMO DATA'}</div>
        <h1>{name}</h1>
        <div className="bm-dashboard-meta">
          <span>Branch ID: {branch.code}</span>
          {!workspace && <span className="bm-dashboard-mode">Demo Mode</span>}
        </div>
        <p className="bm-dashboard-intro">Manage branch inventory, warehouse requests and day-to-day operations in one place.</p>
        <div className="bm-dashboard-details">
          {branchFields.map(({label,value,icon}) => <div className="bm-dashboard-detail" key={label}>
            <span className="bm-dashboard-detail-icon"><BranchHomeIcon name={icon} size={22}/></span>
            <div><span>{label}</span><strong>{value}</strong></div>
          </div>)}
        </div>
      </div>
      {isMoratuwa && <figure className="bm-dashboard-visual">
        <img src="/branch-assets/moratuwa-branch-illustration.webp" alt="Illustrative exterior of a modern branch and loading area" width={1100} height={619}/>
        <figcaption>Moratuwa Branch · Illustrative image</figcaption>
      </figure>}
    </section>
    <div className="bm-dashboard-section-heading"><h2>Inventory overview</h2><span>{workspace ? 'Current branch records' : 'Sample inventory figures'}</span></div>
    <BranchOverview workspace={workspace} identity={false}/>

    <div className="bm-home-main-grid">
      <InventoryTrendChart entries={workspace?.entries}/>
      <aside className="bm-priority-card" aria-label="Branch priorities">
        <header><h2>Branch priorities</h2><p>{name} · {branch.code}</p></header>
        <div className="bm-priority-alert"><span className="bm-priority-warning"><BranchHomeIcon name="warning" size={24}/></span>
          <div><strong>STOCK AT RISK</strong><b>{workspace ? low : 24} low-stock · {workspace ? out : 6} out-of-stock</b><small>Prioritize urgent restocking today</small></div>
        </div>
        <div className="bm-priority-label"><span>NEXT ACTIONS</span><span>Review</span></div>
        <div className="bm-priority-actions">
          {quickActions.map(action=><button className="bm-priority-action" type="button" key={action.id} onClick={()=>go(action.id)}>
            <span className={`bm-priority-action-icon bm-priority-action-icon--${action.tone}`}><BranchHomeIcon name={action.icon} size={21}/></span>
            <span className="bm-priority-action-copy"><strong>{action.title}</strong><small>{workspace?({inventory:`${low} low stock · ${out} out of stock`,requests:`${pending} requests pending`,exceptions:`${exceptions} exceptions pending`}[action.id]??'Open branch records'):action.description}</small></span>
            <span className={`bm-priority-chevron bm-priority-chevron--${action.tone}`} aria-hidden="true">›</span>
          </button>)}
        </div>
        <button className="bm-open-requests" type="button" onClick={()=>go('requests')}>Open branch requests <span aria-hidden="true">↗</span></button>
      </aside>
    </div>

    <section className="bm-secondary-metrics" aria-label="Additional stock indicators">
      <article className="bm-secondary-card bm-secondary-card--teal"><BranchHomeIcon name="calendar" size={39}/>
        <div><h3>Pending stock exceptions</h3><div className="bm-secondary-value-row"><strong>{exceptions}</strong><div className="bm-secondary-change"><b>{workspace?'Live total':'Demo total'}</b><small>awaiting review</small></div></div></div>
      </article>
      <article className="bm-secondary-card bm-secondary-card--olive"><BranchHomeIcon name="writeoff" size={39}/>
        <div><h3>Pending write-offs</h3><div className="bm-secondary-value-row"><strong>{workspace?workspace.entries.filter(e=>['Damage','Expiry'].includes(e.kind)&&e.status==='Pending').length:'07'}</strong><div className="bm-secondary-change negative"><b>{workspace?'Live total':'Demo total'}</b><small>awaiting review</small></div></div></div>
      </article>
    </section>
    {workspace && <div className="bm-pages"><Panel title="Recent activity" action={<button className="bp-secondary" onClick={()=>go('history')}>View history</button>}>
      {workspace.entries.filter(entry=>entry.kind!=='Message').slice(0,5).map(entry=>
        <div className="bm-activity-row" key={entry.id}><span><b>{entry.kind}</b><small>{new Date(entry.createdUtc).toLocaleString()}</small></span><Status status={entry.status}/></div>)}
      {!workspace.entries.some(entry=>entry.kind!=='Message') && <p className="bp-empty-inline">No branch activity yet.</p>}
    </Panel></div>}
  </div>
}
