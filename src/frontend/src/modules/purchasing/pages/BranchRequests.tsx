import { useEffect, useState } from 'react'
import {
  DefinitionList,
  Panel,
  RecordButton,
  RecordList,
  SelectField,
} from '../components/WorkspaceUI'
import type { BranchDemand, PurchasingWorkspaceService } from '../types/domain'

export function BranchRequests({
  service,
  search,
}: {
  service: PurchasingWorkspaceService
  search: string
}) {
  const [records, setRecords] = useState<BranchDemand[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [order, setOrder] = useState('')
  useEffect(() => {
    let active = true
    const load = async () => {
      if (!service.getBranchRequests) throw new Error('Branch requests unavailable')
      return service.getBranchRequests()
    }
    void load()
      .then((rows) => {
        if (active) setRecords(rows)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [attempt, service])
  const refresh = () => {
    setRecords(null)
    setFailed(false)
    setAttempt((value) => value + 1)
  }
  if (failed)
    return (
      <Panel title="Branch requests">
        <p role="alert">Could not load warehouse requests.</p>
        <button onClick={refresh}>Retry</button>
      </Panel>
    )
  if (!records) return <p role="status">Loading branch requests…</p>
  const visible = records.filter(
    (row) =>
      (!status || row.status === status) &&
      [
        row.id,
        row.branch,
        row.warehouse,
        row.status,
        ...row.lines.flatMap((line) => [line.product, line.sku]),
      ]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  if (order) visible.reverse()
  const selected = visible.find((row) => row.id === selectedId) ?? visible[0]
  return (
    <>
      <div className="p-filter-bar">
        <SelectField
          label="Request status"
          value={status}
          onChange={setStatus}
          options={[...new Set(records.map((row) => row.status))].map((value) => ({
            value,
            label: value,
          }))}
        />
        <SelectField
          label="Sort"
          value={order}
          onChange={setOrder}
          all="Newest first"
          options={[{ value: 'old', label: 'Oldest first' }]}
        />
        <button onClick={refresh}>Refresh requests</button>
      </div>
      <div className="p01-columns p-two-column">
        <Panel
          title="Branch requests"
          subtitle="Branch managers submit these requests for warehouse review."
        >
          <RecordList
            key={JSON.stringify([search, status, order])}
            records={visible}
            empty={records.length ? 'No matching requests.' : 'No branch requests yet.'}
            render={(row) => (
              <RecordButton
                title={row.branch + ' · ' + row.id.slice(0, 8)}
                status={row.status}
                note={row.warehouse + ' · ' + new Date(row.createdUtc).toLocaleString()}
                selected={selected?.id === row.id}
                onClick={() => setSelectedId(row.id)}
              />
            )}
          />
        </Panel>
        <Panel title="Requested items">
          {selected ? (
            <DefinitionList
              items={selected.lines.map((line) => [line.sku, line.product + ' × ' + line.quantity])}
            />
          ) : (
            <p>Select a request.</p>
          )}
        </Panel>
      </div>
    </>
  )
}
