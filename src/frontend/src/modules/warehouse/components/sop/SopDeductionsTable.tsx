import { useWarehouse } from '../../data/warehouseStore'
import type { Dispatch, SetStateAction } from 'react'
import { FindingPill } from './FindingPill'
import type { ManagerSopDeduction } from '../../types/warehouseTypes'

export function SopDeductionsTable({
  setSelectedDeduction,
}: {
  setSelectedDeduction: Dispatch<SetStateAction<ManagerSopDeduction | null>>
}) {
  const { sopDeductions } = useWarehouse()

  return (
    <section className="wm-card">
      <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Audit Deduction Ledger</h3>
      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>Finding ID</th>
              <th>Criterion</th>
              <th>Department</th>
              <th>Zone</th>
              <th>Marks</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {sopDeductions.map((d) => (
              <tr key={d.id} onClick={() => setSelectedDeduction(d)} style={{ cursor: 'pointer' }}>
                <td>
                  <strong>{d.id}</strong>
                </td>
                <td>{d.criterion}</td>
                <td>{d.department}</td>
                <td className="wm-td-muted">{d.zone}</td>
                <td>
                  <strong className="wm-text-red">{d.marksDeducted}</strong>
                </td>
                <td>
                  <FindingPill status={d.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
