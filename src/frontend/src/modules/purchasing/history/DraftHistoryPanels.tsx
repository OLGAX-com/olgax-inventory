import { Information, Panel, RecordButton, RecordList } from '../components/WorkspaceUI'
import type { PurchaseOrder, PurchasingData, PurchasingRoute } from '../types/domain'
import { dateLabel, supplierName } from '../utils/workspace'

/** Lists the matching drafts. A new `filterKey` returns the list to its first page. */
export function DraftList({
  data,
  records,
  selected,
  filterKey,
  onSelect,
  navigate,
}: {
  data: PurchasingData
  records: PurchaseOrder[]
  selected?: PurchaseOrder
  filterKey: string
  onSelect: (orderId: string) => void
  navigate: (route: PurchasingRoute) => void
}) {
  return (
    <Panel title="Purchase order history" subtitle="Select a saved draft to review its revisions.">
      <RecordList
        key={filterKey}
        records={records}
        empty={data.orders.length ? 'No saved drafts match these filters.' : 'No saved drafts yet.'}
        render={(order) => (
          <RecordButton
            selected={order.id === selected?.id}
            title={order.reference + ' - ' + supplierName(data, order.supplierId)}
            note={[
              order.warehouse,
              dateLabel(order.createdOn),
              'Revision ' + (order.revision ?? 1),
            ].join(' / ')}
            status={order.status}
            onClick={() => onSelect(order.id)}
          />
        )}
      />
      {selected && (
        <Information title={'Selected record - ' + selected.reference}>
          <p>
            {selected.lines.length} {selected.lines.length === 1 ? 'line' : 'lines'}. Last saved{' '}
            {dateLabel(selected.updatedAtUtc?.slice(0, 10) ?? selected.createdOn)}.
          </p>
          <button type="button" onClick={() => navigate({ screen: 'P05', orderId: selected.id })}>
            View PO details
          </button>
          <button type="button" onClick={() => onSelect(selected.id)}>
            View revisions
          </button>
        </Information>
      )}
    </Panel>
  )
}

export function DraftsPerSupplier({
  data,
  counts,
  canExport,
  onExport,
}: {
  data: PurchasingData
  counts: Map<string, number>
  canExport: boolean
  onExport: () => void
}) {
  return (
    <Panel title="Supplier performance" subtitle="Drafts grouped by supplier">
      {!counts.size && <p>No suppliers in the matching drafts.</p>}
      <ul className="p-record-list">
        {Array.from(counts, ([id, count]) => (
          <li className="p-stat-record" key={id}>
            <strong>{supplierName(data, id)}</strong>
            <p>
              {count} {count === 1 ? 'draft' : 'drafts'}
            </p>
          </li>
        ))}
      </ul>
      <Information title="Delivery performance">
        <p>
          Measuring reliability requires agreed delivery dates and confirmed receipts for completed
          orders.
        </p>
      </Information>
      <button type="button" className="p01-primary" disabled={!canExport} onClick={onExport}>
        Export purchase history CSV
      </button>
    </Panel>
  )
}
