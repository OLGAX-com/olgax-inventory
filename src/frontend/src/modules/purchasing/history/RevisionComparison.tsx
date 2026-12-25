import type { ReactNode } from 'react'
import { SelectField } from '../components/WorkspaceUI'
import type { Revisions } from './useRevisions'

/** Shows one saved revision, or two of them side by side when the record has more than one. */
export function RevisionComparison<Revision extends { revision: number }>({
  title,
  label,
  history,
  renderSnapshot,
}: {
  title: string
  label: string
  history: Revisions<Revision>
  renderSnapshot: (revision: Revision) => ReactNode
}) {
  const { revisions, olderNumber, newerNumber, setOlderNumber, setNewerNumber } = history
  const older = revisions.find((item) => String(item.revision) === olderNumber)
  const newer = revisions.find((item) => String(item.revision) === newerNumber)
  const options = revisions.map((item) => ({
    value: String(item.revision),
    label: `Revision ${item.revision}`,
  }))
  if (revisions.length === 1) return older ? renderSnapshot(older) : null
  return (
    <section className="p-revision-comparison" aria-label={label}>
      <h3>{title}</h3>
      <div className="p-filter-bar">
        <SelectField
          label="Revision A"
          value={olderNumber}
          onChange={setOlderNumber}
          options={options}
        />
        <SelectField
          label="Revision B"
          value={newerNumber}
          onChange={setNewerNumber}
          options={options}
        />
      </div>
      {older && newer && (
        <div className="p01-columns p-two-column">
          {renderSnapshot(older)}
          {renderSnapshot(newer)}
        </div>
      )}
    </section>
  )
}
