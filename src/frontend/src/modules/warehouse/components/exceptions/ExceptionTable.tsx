import { useWarehouse } from '../../data/warehouseStore'
import type { Dispatch, SetStateAction } from 'react'
import { WarehouseIcon } from '../WarehouseIcons'
import type { WarehouseException } from '../../types/warehouseTypes'

export function ExceptionTable({
  filtered,
  selectedExc,
  setSelectedId,
}: {
  filtered: WarehouseException[]
  selectedExc: WarehouseException
  setSelectedId: Dispatch<SetStateAction<string>>
}) {
  const { isRealMode } = useWarehouse()

  return (
    <div className="wm-table-wrap">
      <table className="wm-table">
        <thead>
          <tr>
            <th>ID</th>
            <th>Issue / Product</th>
            <th>Reported From</th>
            <th>Priority</th>
            <th>Status</th>
            <th>Date</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {isRealMode && filtered.length === 0 && (
            <tr>
              <td className="wm-empty-cell" colSpan={7}>
                No exceptions match this view.
              </td>
            </tr>
          )}
          {filtered.map((exc) => (
            <tr
              key={exc.id}
              className={selectedExc?.id === exc.id ? 'wm-row--selected' : ''}
              onClick={() => {
                setSelectedId(exc.id)
              }}
              style={{ cursor: 'pointer' }}
            >
              <td>
                <strong className="wm-text-primary">{exc.id}</strong>
              </td>
              <td>
                <strong>
                  {exc.type} · {exc.product}
                </strong>
              </td>
              <td className="wm-td-muted">{exc.reportedBy}</td>
              <td>
                <span
                  className={`wm-status-pill ${
                    exc.severity === 'High'
                      ? 'wm-status-pill--error'
                      : exc.severity === 'Medium'
                        ? 'wm-status-pill--pending'
                        : 'wm-status-pill--blue'
                  }`}
                >
                  {exc.severity}
                </span>
              </td>
              <td>
                <span
                  className={`wm-status-pill ${
                    exc.status === 'Resolved'
                      ? 'wm-status-pill--resolved'
                      : exc.status === 'Investigating'
                        ? 'wm-status-pill--blue'
                        : 'wm-status-pill--pending'
                  }`}
                >
                  {exc.status}
                </span>
              </td>
              <td className="wm-td-muted">{exc.reportedDate}</td>
              <td>
                <span
                  className="wm-link-btn"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                >
                  <WarehouseIcon name="eye" size={14} /> View
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
