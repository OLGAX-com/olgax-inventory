import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { BranchBanner } from '../components/BranchBanner'
import { total, type StockRequest, type RequestStatus } from '../data/portalData'

export function PageFrame({title,subtitle,children,tag,overview=true,header=true}:{title:string;subtitle:string;children:ReactNode;tag?:string;overview?:boolean;header?:boolean}){
 return <div className="bm-home bm-pages">{overview&&<BranchBanner/>}{header&&<div className="bp-title"><div><h1>{title}</h1><p>{subtitle}</p></div>{tag&&<span className="bp-title-tag">{tag}</span>}</div>}{children}</div>
}
export function Panel({title,subtitle,children,action,className=''}:{title:string;subtitle?:string;children:ReactNode;action?:ReactNode;className?:string}){
 return <section className={`bp-panel ${className}`}><div className="bp-panel-head"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{action}</div>{children}</section>
}
export function StatCard({label,value,caption,tone='blue'}:{label:string;value:string;caption:string;tone?:string}){
 return <article className="bp-stat"><span>{label}</span><strong className={`bp-color-${tone}`}>{value}</strong><small>{caption}</small></article>
}
export function Status({status}:{status:string}){return <span className={`bp-status bp-status--${status.toLowerCase().replace(/\s+/g,'-')}`}>● {status}</span>}
export function RequestTable({requests,searchPlaceholder='Search request ID or item...',showControls=true}:{requests:StockRequest[];searchPlaceholder?:string;showControls?:boolean}){
 const [filter,setFilter]=useState<'All'|RequestStatus>('All'),[search,setSearch]=useState(''),[expanded,setExpanded]=useState<string|null>(requests[0]?.id??null),[page,setPage]=useState(1)
 const filtered=useMemo(()=>requests.filter(r=>(filter==='All'||r.status===filter)&&(!search||[r.id,...r.items.map(i=>i.name)].join(' ').toLowerCase().includes(search.toLowerCase()))),[requests,filter,search])
 const limit=5,visible=filtered.slice((page-1)*limit,page*limit),pages=Math.max(1,Math.ceil(filtered.length/limit))
 return <>
 {showControls&&<div className="bp-request-filters"><div className="bp-tabs">{(['All','Pending','Approved','Rejected'] as const).map(tab=><button key={tab} type="button" className={filter===tab?'is-active':''} onClick={()=>{setFilter(tab);setPage(1)}}>{tab==='All'?'All requests':tab} <small>{String(tab==='All'?requests.length:requests.filter(x=>x.status===tab).length).padStart(2,'0')}</small></button>)}</div><input value={search} type="search" placeholder={searchPlaceholder} aria-label="Search requests" onChange={e=>{setSearch(e.target.value);setPage(1)}}/></div>}
 <div className="bp-table-scroll"><div className="bp-request-table"><div className="bp-request-cols"><span>Request ID / Destination</span><span>Sent on</span><span>Requested items</span><span>Total quantity</span><span>Status</span><span/></div>
 {visible.map(r=><div key={r.id}><button type="button" className={`bp-request-row ${expanded===r.id?'is-expanded':''}`} onClick={()=>setExpanded(expanded===r.id?null:r.id)} aria-expanded={expanded===r.id}><span className="bp-request-name"><b className="bp-cube">⬡</b><span><strong>{r.id}</strong><small>To warehouse</small></span></span><span>{r.date}</span><span><strong>{r.items.map(x=>x.name).join(', ')}</strong><small>{r.items.length} {r.items.length===1?'item':'items'}</small></span><span>{total(r)} units</span><Status status={r.status}/><b>{expanded===r.id?'⌃':'⌄'}</b></button>
 {expanded===r.id&&<div className="bp-request-expand"><div><strong>{r.id} · Item details</strong>{r.items.map(x=><p key={x.sku}>{x.sku} · {x.name}<span>{x.quantity} units</span></p>)}</div><div><strong>Request activity</strong><p className="bp-color-green">✓ Sent by {r.actor} · {r.date}</p><p>{r.status==='Pending'?'Awaiting warehouse review':r.status==='Approved'?'Approved by warehouse':'Rejected — review requested quantities'}</p></div></div>}</div>)}
 {!visible.length&&<div className="bp-empty-inline">No requests match the selected filters.</div>}</div></div>
 <div className="bp-table-footer"><span>Showing {visible.length?((page-1)*limit+1):0}–{Math.min(page*limit,filtered.length)} of {filtered.length} requests</span><div><button disabled={page===1} onClick={()=>setPage(p=>p-1)}>Previous</button><b>{page} / {pages}</b><button disabled={page===pages} onClick={()=>setPage(p=>p+1)}>Next →</button></div></div>
 </>
}
