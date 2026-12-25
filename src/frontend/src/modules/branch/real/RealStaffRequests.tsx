import { useState } from 'react'
import { SentRequests } from '../../branch-staff/components/requests/SentRequests'
import { StockRequestEditor } from '../../branch-staff/components/requests/StockRequestEditor'
import { StaffMetrics, StaffTitle } from '../../branch-staff/components/StaffUI'
import { isLowStock } from '../services/branchRules'
import {
  activeProducts,
  productById,
  productBySku,
  staffRequests,
  stockOf,
} from '../services/branchViews'
import type { SaveBranchRecord, Workspace } from './branchApi'

export function RealStaffRequests({ data, save }: { data: Workspace; save: SaveBranchRecord }) {
  const [notice, setNotice] = useState('')
  const requests = staffRequests(data)
  const countOf = (status: string) => requests.filter((request) => request.status === status).length
  return (
    <>
      <StaffTitle
        eyebrow="requests"
        title="Stock Requests"
        description="Notify your branch manager when products are running low and track your requests."
        branch={data.member.name}
      />
      <StaffMetrics
        cards={[
          {
            title: 'TOTAL REQUESTS',
            value: String(requests.length),
            detail: 'Sent to branch manager',
          },
          {
            title: 'PENDING REVIEW',
            value: String(countOf('Pending')).padStart(2, '0'),
            detail: 'Awaiting manager response',
          },
          { title: 'APPROVED', value: String(countOf('Approved')), detail: 'Manager approved' },
          {
            title: 'NEEDS ATTENTION',
            value: String(countOf('Rejected')),
            detail: 'Follow-up required',
          },
        ]}
      />
      <StockRequestEditor
        products={activeProducts(data).map((product) => ({
          ...product,
          stock: stockOf(data, product.id)?.quantity ?? 0,
        }))}
        initial={{ sku: '', quantity: '', note: '' }}
        alerts={data.stocks.filter(isLowStock).flatMap((stock) => {
          const product = productById(data, stock.skuId)
          return product ? [{ sku: product.sku, priority: 'High' }] : []
        })}
        branch={data.member.name}
        sender={data.member.fullName ?? ''}
        hint="Your branch manager can review this request."
        onSend={async (draft, product) => {
          setNotice('')
          const saved = await save('entries', 'POST', {
            kind: 'Request',
            skuId: productBySku(data, product.sku)?.id,
            quantity: Number(draft.quantity),
            priority: draft.priority,
            note: draft.note,
            recipientId: null,
          })
          if (saved) setNotice(`${product.name} — ${Number(draft.quantity)} units`)
        }}
      />
      <SentRequests requests={requests} empty="No requests yet." />
      {notice && <p role="status">Request sent · {notice}</p>}
    </>
  )
}
