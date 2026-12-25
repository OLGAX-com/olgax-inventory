import { useEffect, useState } from 'react'
import type { RealSession } from '../../../services/auth'
import { Panel } from '../components/ui/BranchUI'
import { SessionExpired } from './branchApi'
import { employmentFields, getManagerEmployment, type ManagerEmployment } from './managerEmployment'
import { ReadOnlyDetailsGrid } from '../../shared'

type State = { status: 'loading' | 'error' } | { status: 'ready'; details: ManagerEmployment }

export function ManagerEmploymentSection({
  session,
  onExpired,
}: {
  session: RealSession
  onExpired: () => void
}) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const pending = new AbortController()
    async function load() {
      try {
        const details = await getManagerEmployment(session, pending.signal)
        if (!pending.signal.aborted) setState({ status: 'ready', details })
      } catch (error) {
        if (pending.signal.aborted) return
        if (error instanceof SessionExpired) onExpired()
        else setState({ status: 'error' })
      }
    }
    void load()
    return () => pending.abort()
  }, [session, onExpired, attempt])
  function retry() {
    setState({ status: 'loading' })
    setAttempt((value) => value + 1)
  }
  return <EmploymentPanel state={state} onRetry={retry} />
}

export function EmploymentPanel({ state, onRetry }: { state: State; onRetry: () => void }) {
  return (
    <Panel
      title="Employment & Account Details"
      subtitle="Current warehouse assignment is shown for reference. HR-controlled fields may need approval."
    >
      {state.status === 'loading' && <p role="status">Loading employment details…</p>}
      {state.status === 'error' && (
        <div role="alert">
          Employment details could not be loaded.{' '}
          <button type="button" className="bp-secondary" onClick={onRetry}>
            Retry
          </button>
        </div>
      )}
      {state.status === 'ready' && (
        <ReadOnlyDetailsGrid fields={employmentFields(state.details)} columns={4} />
      )}
      <p className="bp-muted">
        HR manages the joined date, experience, employment type, employee ID and monthly salary.
      </p>
    </Panel>
  )
}
