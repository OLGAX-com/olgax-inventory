import type { StaffRequest } from '../../types/staffTypes'
import { StaffPanel, StaffPill, StaffTable } from '../StaffUI'

export function SentRequests({ requests, empty }: { requests: StaffRequest[]; empty?: string }) {
  return (
    <>
      <StaffPanel title="Sent requests" description="Your messages and their review status">
        <StaffTable
          columns={['REQUEST / PRODUCT', 'QTY NEEDED', 'PRIORITY', 'SENT', 'STATUS']}
          empty={!requests.length && empty}
        >
          {requests.map((request) => (
            <tr key={request.id}>
              <td>
                <strong>
                  {request.id} · {request.product}
                </strong>
              </td>
              <td>{request.qty} units</td>
              <td>{request.priority}</td>
              <td>{request.date}</td>
              <td>
                <StaffPill status={request.status} />
                {request.review && (
                  <>
                    <p>
                      {request.review.actor} · {request.review.date}
                    </p>
                    {request.review.comment && (
                      <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                        {request.review.comment}
                      </p>
                    )}
                  </>
                )}
              </td>
            </tr>
          ))}
        </StaffTable>
      </StaffPanel>
      <div className="bs-info">
        Staff may report shortages to the Branch Manager. Warehouse replenishment requires manager
        review and approval.
      </div>
    </>
  )
}
