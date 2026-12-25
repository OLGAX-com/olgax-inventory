import { useWarehouse } from '../../data/warehouseStore'
import type { WarehousePage } from '../../types/warehouseTypes'

export function HomeActivity({
  onNavigate,
  liveAccuracyPct,
  liveBranchesCount,
}: {
  onNavigate: (p: WarehousePage) => void
  liveAccuracyPct: string
  liveBranchesCount: number
}) {
  const { isRealMode, logs } = useWarehouse()

  return (
    <div className="wm-supporting-grid">
      <div
        className="wm-supporting-card"
        onClick={() => onNavigate('history')}
        role="button"
        tabIndex={0}
      >
        <img
          src="/figma-assets/warehouse/metric-movements.svg"
          alt=""
          className="wm-supporting-icon"
        />
        <div className="wm-supporting-body">
          <h4>Today&apos;s Movements</h4>
          <div className="wm-supporting-val-row">
            <span className="wm-supporting-val wm-supporting-val--olive">
              {isRealMode ? logs.length : 87}
            </span>
            <div className="wm-supporting-delta">
              <strong>{isRealMode ? 'Live' : '↑ 10%'}</strong>
              <small>{isRealMode ? 'logged events' : 'than yesterday'}</small>
            </div>
          </div>
        </div>
      </div>

      <div
        className="wm-supporting-card"
        onClick={() => onNavigate('reports')}
        role="button"
        tabIndex={0}
      >
        <img
          src="/figma-assets/warehouse/metric-accuracy.svg"
          alt=""
          className="wm-supporting-icon"
        />
        <div className="wm-supporting-body">
          <h4>Stock Accuracy</h4>
          <div className="wm-supporting-val-row">
            <span className="wm-supporting-val wm-supporting-val--teal">
              {isRealMode ? liveAccuracyPct : '98.4%'}
            </span>
            <div className="wm-supporting-delta">
              <strong>{isRealMode ? 'Approved counts' : '↑ 22%'}</strong>
              <small>{isRealMode ? 'without variance' : 'within 7 days'}</small>
            </div>
          </div>
        </div>
      </div>

      <div
        className="wm-supporting-card"
        onClick={() => onNavigate('requests')}
        role="button"
        tabIndex={0}
      >
        <img
          src="/figma-assets/warehouse/metric-branches.svg"
          alt=""
          className="wm-supporting-icon"
        />
        <div className="wm-supporting-body">
          <h4>Branches Served</h4>
          <div className="wm-supporting-val-row">
            <span className="wm-supporting-val wm-supporting-val--teal">
              {isRealMode ? String(liveBranchesCount).padStart(2, '0') : '06'}
            </span>
            <div className="wm-supporting-delta">
              <strong>{isRealMode ? 'Active' : '↑ 20%'}</strong>
              <small>{isRealMode ? 'branch hubs' : 'new branches'}</small>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
