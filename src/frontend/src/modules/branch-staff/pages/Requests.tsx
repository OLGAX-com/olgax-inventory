import { useState } from 'react'
import { SentRequests } from '../components/requests/SentRequests'
import { StockRequestEditor } from '../components/requests/StockRequestEditor'
import { StaffDialog, StaffMetrics, StaffTitle } from '../components/StaffUI'
import { demoCategories, demoStockAlerts, demoStockRequest } from '../data/demo/requests'
import { useStaff } from '../data/staffStore'

export function Requests() {
  const { requests, products, addRequest } = useStaff()
  const [sent, setSent] = useState('')
  // The sample cards also count older requests that are not in the list.
  const pending = requests.filter((request) => request.status === 'Pending').length + 4
  return (
    <>
      <StaffTitle
        eyebrow="requests"
        title="Stock Requests"
        description="Notify your branch manager when products are running low and track your requests."
      />
      <StaffMetrics
        cards={[
          {
            title: 'TOTAL REQUESTS',
            value: String(requests.length + 15),
            detail: 'Sent to branch manager',
          },
          {
            title: 'PENDING REVIEW',
            value: String(pending).padStart(2, '0'),
            detail: 'Awaiting manager response',
          },
          { title: 'APPROVED', value: '11', detail: 'Manager approved' },
          { title: 'NEEDS ATTENTION', value: '02', detail: 'Follow-up required' },
        ]}
      />
      <StockRequestEditor
        products={products}
        initial={demoStockRequest}
        alerts={demoStockAlerts}
        branch="Moratuwa"
        sender="Nimal Kariyawasam"
        categories={demoCategories}
        hint="Your message will be recorded locally for this demo."
        onSend={(draft, product) => {
          addRequest({
            id: `REQ-${Date.now().toString().slice(-5)}`,
            sku: product.sku,
            product: product.name,
            qty: Number(draft.quantity),
            priority: draft.priority,
            date: new Date().toLocaleString(),
            status: 'Pending',
            note: draft.note,
          })
          setSent(`${product.name} — ${Number(draft.quantity)} units`)
        }}
      />
      <SentRequests requests={requests} />
      {sent && (
        <StaffDialog
          title="Request sent successfully!"
          message="Your low-stock request was recorded for the Branch Manager's review in this browser demo."
          details={
            <>
              <strong>REQUEST SUMMARY</strong>
              <p>{sent}</p>
              <small>To: Branch Manager · Pending review</small>
            </>
          }
          back="Back to Requests"
          onClose={() => setSent('')}
        />
      )}
    </>
  )
}
