import { Panel } from '../components/WorkspaceUI'
import { activityByMonth } from '../utils/draftReports'

const highestBarPixels = 135

/** `ready` is false until drafts and quotations are both loaded. */
export function ActivityChart({ dates, ready }: { dates: string[]; ready: boolean }) {
  const bars = activityByMonth(dates)
  const peak = Math.max(1, ...bars.map(([, count]) => count))
  return (
    <Panel
      title="Purchasing activity"
      subtitle="Drafts and quotations created in the latest 12 active months matching your filters."
    >
      {!ready && <p>Chart requires both activity sources.</p>}
      {ready && bars.length === 0 && <p>No activity in this period.</p>}
      {ready && bars.length > 0 && (
        <ol className="p-activity-chart">
          {bars.map(([label, count]) => (
            <li key={label}>
              <strong>{count}</strong>
              <span style={{ height: (count / peak) * highestBarPixels + 'px' }} />
              <time dateTime={label}>{label}</time>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  )
}
