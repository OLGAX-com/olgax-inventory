import { matchesSearch } from '../../../utils/search'
import { useMemo, useState } from 'react'
import { MetricCard } from '../components/MetricCard'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { WarehouseConfirmModal } from '../components/WarehousePopups'
import { useWarehouse } from '../data/warehouseStore'
import { datedFileName, downloadWarehouseCsv } from '../utils/warehouseExport'
import { ExceptionHistory } from '../components/history/ExceptionHistory'
import { RelocationHistory } from '../components/history/RelocationHistory'
import { AdjustmentHistory } from '../components/history/AdjustmentHistory'
import { MovementHistory } from '../components/history/MovementHistory'
import { HistoryFilters } from '../components/history/HistoryFilters'

export function HistoryPage() {
  const { logs, adjustments, exceptions, isRealMode, requests } = useWarehouse()

  const [search, setSearch] = useState('')
  const [typeTab, setTypeTab] = useState<
    'All' | 'Stock Movements' | 'Adjustments' | 'Storage Locations' | 'Exceptions'
  >('All')
  const [branchFilter, setBranchFilter] = useState('All')
  const [staffFilter, setStaffFilter] = useState('All')
  const [since, setSince] = useState(0)
  const [range, setRange] = useState('All')
  const [downloadModal, setDownloadModal] = useState(false)

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      const mSearch = matchesSearch(search, [log.reference, log.detail, log.actor, log.location])
      const mStaff = staffFilter === 'All' || log.actor === staffFilter
      const branch =
        branchFilter === 'All' ||
        requests.some(
          (request) =>
            request.branchName === branchFilter &&
            (request.id === log.reference || log.detail.includes(request.branchName)),
        )
      const withinRange = range === 'All' || (log.createdAt && Date.parse(log.createdAt) >= since)
      return mSearch && mStaff && branch && withinRange
    })
  }, [logs, search, staffFilter, branchFilter, requests, range, since])

  const movementLogs =
    isRealMode && typeTab === 'All'
      ? filteredLogs
      : filteredLogs.filter((l) => l.type === 'Receipt' || l.type === 'Dispatch')
  const relocationLogs = filteredLogs.filter((l) => l.type === 'Relocation')

  const unfiltered = !search && staffFilter === 'All' && branchFilter === 'All' && range === 'All'
  const matchesRecord = (entry: { id: string }) =>
    unfiltered || filteredLogs.some((log) => log.reference === entry.id)
  const visibleAdjustments = isRealMode
    ? adjustments.filter(matchesRecord)
    : adjustments.slice(0, 4)
  const visibleExceptions = isRealMode ? exceptions.filter(matchesRecord) : exceptions.slice(0, 4)
  const exportLogs =
    !isRealMode || typeTab === 'All'
      ? filteredLogs
      : typeTab === 'Stock Movements'
        ? movementLogs
        : typeTab === 'Storage Locations'
          ? relocationLogs
          : filteredLogs.filter(
              (log) => log.type === (typeTab === 'Adjustments' ? 'Adjustment' : 'Exception'),
            )

  const resetFilters = () => {
    setSearch('')
    setTypeTab('All')
    setBranchFilter('All')
    setStaffFilter('All')
    setRange('All')
  }

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <span className="wm-eyebrow">CENTRAL WAREHOUSE / HISTORY</span>
          <h2>Warehouse History</h2>
          <p>
            Warehouse and branch transactions, adjustments, locations and exceptions — in one view.
          </p>
        </div>
        <div className="wm-page-header-actions">
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => {
              downloadWarehouseCsv(
                datedFileName('warehouse-audit-history'),
                ['Timestamp', 'Type', 'Reference', 'Detail', 'Actor', 'Location'],
                exportLogs.map((l) => [
                  l.timestamp,
                  l.type,
                  l.reference,
                  l.detail,
                  l.actor,
                  l.location,
                ]),
              )
              setDownloadModal(true)
            }}
          >
            <WarehouseIcon name="download" size={14} />
            <span>Export History</span>
          </button>
        </div>
      </div>

      <div className="wm-metrics-grid">
        <MetricCard
          tone="blue"
          title={isRealMode ? 'Recent activity' : 'Total Movements'}
          value={isRealMode ? logs.length : '1,248'}
          foot="Overall logged warehouse events"
          icon="history"
        />
        <MetricCard
          tone="green"
          title="Received / Purchasing"
          value={isRealMode ? logs.filter((l) => l.type === 'Receipt').length : 486}
          foot="Supplier inbound receipts"
          icon="truck"
        />
        <MetricCard
          tone="blue"
          title={isRealMode ? 'Dispatch activity' : 'Dispatched / Branches'}
          value={isRealMode ? logs.filter((l) => l.type === 'Dispatch').length : 592}
          foot="Branch replenishment dispatches"
          icon="arrowUpRight"
        />
        <MetricCard
          tone="amber"
          title="Approved Adjustments"
          value={isRealMode ? adjustments.filter((a) => a.status === 'Approved').length : 170}
          foot="Cycle count & variance adjustments"
          icon="adjustments"
        />
      </div>

      {/* Select History Type Filter Card */}
      <section className="wm-card">
        <div>
          <h3 style={{ fontSize: '15px', fontWeight: 700, marginBottom: '10px' }}>
            Select History Type
          </h3>
          <div className="wm-pill-tabs">
            {(
              ['All', 'Stock Movements', 'Adjustments', 'Storage Locations', 'Exceptions'] as const
            ).map((tab) => (
              <button
                key={tab}
                type="button"
                className={`wm-pill-tab ${typeTab === tab ? 'active' : ''}`}
                onClick={() => setTypeTab(tab)}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <HistoryFilters
          search={search}
          setSearch={setSearch}
          branchFilter={branchFilter}
          setBranchFilter={setBranchFilter}
          staffFilter={staffFilter}
          setStaffFilter={setStaffFilter}
          range={range}
          setRange={setRange}
          setSince={setSince}
          resetFilters={resetFilters}
        />
      </section>

      {/* Section 1: Stock Movement History */}
      {(typeTab === 'All' || typeTab === 'Stock Movements') && (
        <MovementHistory typeTab={typeTab} setTypeTab={setTypeTab} movementLogs={movementLogs} />
      )}

      {/* Section 2: Stock Adjustment History */}
      {(typeTab === 'All' || typeTab === 'Adjustments') && (
        <AdjustmentHistory setTypeTab={setTypeTab} visibleAdjustments={visibleAdjustments} />
      )}

      {/* Section 3: Storage Location Update History */}
      {(typeTab === 'All' || typeTab === 'Storage Locations') && (
        <RelocationHistory setTypeTab={setTypeTab} relocationLogs={relocationLogs} />
      )}

      {/* Section 4: Exceptions History */}
      {(typeTab === 'All' || typeTab === 'Exceptions') && (
        <ExceptionHistory setTypeTab={setTypeTab} visibleExceptions={visibleExceptions} />
      )}

      {downloadModal && (
        <WarehouseConfirmModal
          title="Audit History Exported"
          description="The selected activity records have been exported to CSV."
          badgeText="CSV Exported"
          backLabel="Done"
          onClose={() => setDownloadModal(false)}
        />
      )}
    </div>
  )
}
