import type { Dispatch, SetStateAction } from 'react'

export function FulfillmentTabs({
  activeTab,
  setActiveTab,
  incomingCount,
  approvedCount,
  activePickingCount,
  readyDispatchCount,
  completedCount,
}: {
  activeTab: 'incoming' | 'approved' | 'picking' | 'dispatch' | 'completed'
  setActiveTab: Dispatch<
    SetStateAction<'incoming' | 'approved' | 'picking' | 'dispatch' | 'completed'>
  >
  incomingCount: number
  approvedCount: number
  activePickingCount: number
  readyDispatchCount: number
  completedCount: number
}) {
  return (
    <div className="wm-fulfillment-tabs-bar">
      <button
        type="button"
        className={`wm-fulfillment-tab ${activeTab === 'incoming' ? 'active' : ''}`}
        onClick={() => setActiveTab('incoming')}
      >
        <span>Incoming Requests</span>
        <span className="wm-tab-count-badge">{incomingCount}</span>
      </button>

      <button
        type="button"
        className={`wm-fulfillment-tab ${activeTab === 'approved' ? 'active' : ''}`}
        onClick={() => setActiveTab('approved')}
      >
        <span>Approved Requests</span>
        <span className="wm-tab-count-badge">{approvedCount}</span>
      </button>

      <button
        type="button"
        className={`wm-fulfillment-tab ${activeTab === 'picking' ? 'active' : ''}`}
        onClick={() => setActiveTab('picking')}
      >
        <span>Picking & Packing</span>
        <span className="wm-tab-count-badge wm-tab-count-badge--blue">{activePickingCount}</span>
      </button>

      <button
        type="button"
        className={`wm-fulfillment-tab ${activeTab === 'dispatch' ? 'active' : ''}`}
        onClick={() => setActiveTab('dispatch')}
      >
        <span>Ready for Dispatch</span>
        <span className="wm-tab-count-badge wm-tab-count-badge--amber">{readyDispatchCount}</span>
      </button>

      <button
        type="button"
        className={`wm-fulfillment-tab ${activeTab === 'completed' ? 'active' : ''}`}
        onClick={() => setActiveTab('completed')}
      >
        <span>Completed Requests</span>
        <span className="wm-tab-count-badge wm-tab-count-badge--green">{completedCount}</span>
      </button>
    </div>
  )
}
