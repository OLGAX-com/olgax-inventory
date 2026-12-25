import type { Dispatch, SetStateAction } from 'react'
import { useCaseForm } from './useCaseForm'
import { warehouseLimits } from '../../warehouseLimits'
import type { WarehouseException } from '../../types/warehouseTypes'

export function InvestigationForm({
  selectedExc,
  caseForm,
  setResolveModalExc,
}: {
  selectedExc: WarehouseException
  caseForm: ReturnType<typeof useCaseForm>
  setResolveModalExc: Dispatch<SetStateAction<WarehouseException | null>>
}) {
  return (
    <section className="wm-card">
      <div>
        <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Investigation & Resolution</h3>
        <p>Record findings and follow-ups without opening another screen.</p>
      </div>

      <div className="wm-field">
        <label>INVESTIGATION NOTES</label>
        <textarea
          rows={3}
          className="wm-textarea"
          placeholder={selectedExc.notes}
          value={caseForm.draft.note}
          maxLength={warehouseLimits.exceptionNoteLength}
          onChange={(e) => caseForm.change({ note: e.target.value })}
        />
      </div>

      <div className="wm-form-grid-2">
        <div className="wm-field">
          <label>CASE STATUS</label>
          <select
            className="wm-select"
            disabled={selectedExc.status === 'Resolved'}
            value={caseForm.draft.status}
            onChange={(e) =>
              caseForm.change({ status: e.target.value as WarehouseException['status'] })
            }
          >
            <option value="Investigating">Investigating</option>
            <option value="Open">Open</option>
            {selectedExc.status === 'Resolved' && <option value="Resolved">Resolved</option>}
          </select>
        </div>
        <div className="wm-field">
          <label>NEXT ACTION</label>
          <input
            className="wm-input"
            readOnly={selectedExc.status === 'Resolved'}
            value={caseForm.draft.action}
            maxLength={warehouseLimits.exceptionActionLength}
            onChange={(e) => caseForm.change({ action: e.target.value })}
          />
        </div>
      </div>

      <span className="wm-td-muted">Inventory corrections require approved stock adjustments.</span>

      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: '10px',
          marginTop: 'auto',
        }}
      >
        {selectedExc.status !== 'Resolved' && (
          <button
            type="button"
            className="wm-btn wm-btn--outline"
            onClick={() => setResolveModalExc(selectedExc)}
          >
            Mark Resolved
          </button>
        )}
        <button type="button" className="wm-btn wm-btn--tint" onClick={() => void caseForm.save()}>
          Save Notes
        </button>
      </div>
    </section>
  )
}
