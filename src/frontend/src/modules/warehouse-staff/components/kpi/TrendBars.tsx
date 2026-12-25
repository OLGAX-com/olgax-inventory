import { WarehouseStaffPanel } from '../WarehouseStaffChrome'

type Props = {
  title: string
  description: string
  colour: 'blue' | 'teal' | 'purple' | 'green'
  points: { label: string; value: string; heightPct: number }[]
}

/** One bar for each period. */
export function TrendBars({ title, description, colour, points }: Props) {
  return (
    <WarehouseStaffPanel title={title} description={description}>
      <div className="ws-kpi-bars-row">
        {points.map((point) => (
          <div key={point.label} className="ws-kpi-bar-col">
            <div className="ws-kpi-bar-well">
              <div
                className={`ws-kpi-bar-colfill ws-kpi-bar--${colour}`}
                style={{ height: `${point.heightPct}%` }}
              />
            </div>
            <strong>{point.value}</strong>
            <small>{point.label}</small>
          </div>
        ))}
      </div>
    </WarehouseStaffPanel>
  )
}
