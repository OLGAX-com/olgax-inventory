import { useStaffTaskForm } from './useStaffTaskForm'
import { warehouseLimits } from '../../warehouseLimits'

export function StaffTaskModal({ taskForm }: { taskForm: ReturnType<typeof useStaffTaskForm> }) {
  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && taskForm.close()}
    >
      <div className="wm-modal-card">
        <button type="button" className="wm-modal-close" onClick={taskForm.close}>
          ×
        </button>
        <h2>Assign Shift Task</h2>
        <form className="wm-form-vertical" onSubmit={(e) => void taskForm.submit(e)}>
          <div className="wm-field">
            <label>Task Title</label>
            <input
              className="wm-input"
              value={taskForm.title}
              maxLength={warehouseLimits.taskTitleLength}
              onChange={(e) => taskForm.setTitle(e.target.value)}
              required
            />
          </div>
          <div className="wm-field">
            <label>Priority</label>
            <select
              className="wm-select"
              value={taskForm.tone}
              onChange={(e) =>
                taskForm.setTone(e.target.value as 'blue' | 'amber' | 'green' | 'red')
              }
            >
              <option value="blue">Standard</option>
              <option value="amber">Priority</option>
              <option value="red">Urgent</option>
              <option value="green">Routine</option>
            </select>
          </div>
          <div className="wm-field">
            <label>Task Details</label>
            <textarea
              rows={3}
              className="wm-textarea"
              value={taskForm.detail}
              maxLength={warehouseLimits.taskDetailLength}
              onChange={(e) => taskForm.setDetail(e.target.value)}
              required
            />
          </div>
          {taskForm.error && (
            <p className="wm-text-red" style={{ fontSize: '12.5px', margin: 0 }} role="alert">
              {taskForm.error}
            </p>
          )}
          <div className="wm-modal-btn-row">
            <button type="button" className="wm-btn wm-btn--outline" onClick={taskForm.close}>
              Cancel
            </button>
            <button type="submit" className="wm-btn wm-btn--primary" disabled={taskForm.saving}>
              {taskForm.saving ? 'Assigning...' : 'Assign Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
