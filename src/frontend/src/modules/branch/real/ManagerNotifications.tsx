import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BranchIcon } from '../components/BranchIcon'
import type { Entry, Stock, Workspace } from './branchApi'
import '../styles/branch-notifications.css'

export function ManagerNotifications({ data, issues, low, theme, read, busy, deliveryPreview }: {
  data?: Workspace; issues: Entry[]; low: Stock[]; theme:'light'|'dark'; read:()=>void; busy:boolean; deliveryPreview?:ReactNode
}) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if (!open) return
    const outside = (e:PointerEvent) => {if(!anchor.current?.contains(e.target as Node)) setOpen(false)}
    const escape = (e:KeyboardEvent) => {if(e.key==='Escape'){setOpen(false);anchor.current?.querySelector('button')?.focus()}}
    document.addEventListener('pointerdown',outside)
    document.addEventListener('keydown',escape)
    return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}
  },[open])
  const count = issues.length + low.length
  const rows = [
    ...issues.map(e=>({id:e.id,category:['Damage','Expiry','Near expiry'].includes(e.kind)?'expiry':'request',
      title:e.kind, detail:e.note, time:new Date(e.reviewedUtc ?? e.createdUtc).toLocaleString()})),
    ...low.map(s=>({id:s.skuId,category:'stock',title:s.quantity?'Low stock':'Out of stock',
      detail:(data?.catalog.find(item=>item.id===s.skuId)?.name ?? 'Item')+' · '+s.quantity+' units on hand',time:''})),
  ]
  return <div className="bm-action-anchor bm-np-anchor" ref={anchor}>
    <button type="button" className="bm-icon-button bm-bell" aria-label="Branch notifications" aria-haspopup="dialog"
      aria-expanded={open} onClick={()=>setOpen(!open)}><BranchIcon name="bell" size={22}/>
      {count>0 && <span className="bm-notification-count">{count}</span>}</button>
    {open && <section role="dialog" aria-label="Branch notifications" className="bm-np-panel">
      <div className="bm-np-heading"><div className="bm-np-title-line"><h2>Notifications</h2><span className="bm-np-count">{count}</span></div>
        <p>{data?.member.name ?? 'Branch workspace'}</p><button className="bm-np-close" onClick={()=>setOpen(false)} aria-label="Close notifications">×</button></div>
      <div className="bm-np-divider"/>
      <div className="bm-np-list">{rows.map(row=><article key={row.id} className={'bm-np-card bm-np-card--'+row.category}>
        <span className="bm-np-card-icon"><img alt="" width="24" height="24" src={'/branch-notifications/'+row.category+'-'+theme+'.svg'}/></span>
        <div className="bm-np-card-text"><h3>{row.title}</h3><p>{row.detail}</p>{row.time && <time>{row.time}</time>}</div></article>)}</div>
      {!rows.length && <div className="bm-np-empty">{data?'No pending alerts.':'Branch records unavailable.'}</div>}
      {deliveryPreview}
      {issues.length>0 && <footer className="bm-np-footer"><button className="bm-np-read" disabled={busy} onClick={read}>Mark activity read</button></footer>}
    </section>}
  </div>
}
