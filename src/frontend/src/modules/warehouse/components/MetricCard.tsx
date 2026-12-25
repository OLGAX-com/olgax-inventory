import type { ReactNode } from 'react'
import { WarehouseIcon, type WarehouseIconName } from './WarehouseIcons'

type Tone = 'blue' | 'green' | 'amber' | 'red' | 'teal' | 'purple'

/** One number card of a page summary. It shows either an icon or a picture. */
export function MetricCard({
  tone,
  title,
  value,
  foot,
  icon,
  iconTone = tone,
  iconSize = 22,
  image,
}: {
  tone: Tone
  title: string
  value: ReactNode
  foot: ReactNode
  icon?: WarehouseIconName
  iconTone?: Tone
  iconSize?: number
  image?: string
}) {
  return (
    <div className={`wm-metric-card wm-metric-card--${tone}`}>
      <div className="wm-metric-head">
        <span className="wm-metric-title">{title}</span>
        {image && <img src={image} alt="" className="wm-metric-figma-icon" />}
        {icon && (
          <span className={`wm-metric-svg-icon wm-metric-svg-icon--${iconTone}`}>
            <WarehouseIcon name={icon} size={iconSize} />
          </span>
        )}
      </div>
      <div className="wm-metric-val-row">
        <span className="wm-metric-val">{value}</span>
      </div>
      <span className="wm-metric-foot">{foot}</span>
    </div>
  )
}
