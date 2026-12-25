import { useWarehouse } from '../../data/warehouseStore'
import type { Dispatch, SetStateAction } from 'react'
import type { ManagerSopDeduction } from '../../types/warehouseTypes'

export function SopTabs({
  activeTab,
  setActiveTab,
  summary,
}: {
  activeTab: 'overview' | 'deductions' | 'improvements' | 'warnings'
  setActiveTab: Dispatch<SetStateAction<'overview' | 'deductions' | 'improvements' | 'warnings'>>
  summary: {
    score: number
    maxScore: number
    deducted: number
    restoredMarks: number
    restoredFindings: ManagerSopDeduction[]
    openFindings: ManagerSopDeduction[]
    criticalCount: number
    warningCount: number
    priorityFindings: ManagerSopDeduction[]
  }
}) {
  const { sopDeductions } = useWarehouse()

  return (
    <div className="wm-sop-tabs-bar">
      <button
        type="button"
        className={`wm-sop-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
        onClick={() => setActiveTab('overview')}
      >
        Overview
      </button>
      <button
        type="button"
        className={`wm-sop-tab-btn ${activeTab === 'deductions' ? 'active' : ''}`}
        onClick={() => setActiveTab('deductions')}
      >
        Mark deductions ({sopDeductions.length})
      </button>
      <button
        type="button"
        className={`wm-sop-tab-btn ${activeTab === 'improvements' ? 'active' : ''}`}
        onClick={() => setActiveTab('improvements')}
      >
        Verified improvements ({summary.restoredFindings.length})
      </button>
      <button
        type="button"
        className={`wm-sop-tab-btn ${activeTab === 'warnings' ? 'active' : ''}`}
        onClick={() => setActiveTab('warnings')}
      >
        Warnings ({summary.openFindings.length})
      </button>
    </div>
  )
}
