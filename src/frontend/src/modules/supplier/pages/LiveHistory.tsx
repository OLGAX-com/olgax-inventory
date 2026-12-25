import {
  Banner,
  Metrics,
  Panel,
  Table,
  TableCell,
  TableRow,
  Tag,
} from '../components/ui/SupplierUI'
import { dateLabel, formatCount, match } from '../services/presentation'
import { countReceipts, supplierHistory } from '../services/supplierHistory'
import type { Portal } from '../types/portal'

export function LiveHistory({ portal, search }: { portal: Portal; search: string }) {
  const { orders, proposals, events } = portal.data
  const activity = events.filter(
    (event) =>
      event.kind !== 'Chat' && match(search, event.reference, event.kind, event.status, event.text),
  )
  const sections = supplierHistory(portal.data).map((section) => ({
    ...section,
    rows: section.rows.filter((row) => match(search, ...row)),
  }))
  return (
    <div className="srm-page srm-history">
      <div className="srm-floating-badge">VIEW ONLY</div>
      <Banner
        icon="lock"
        title="Supplier history"
        subtitle="Review dates, quantities and outcomes. Changes are made on the original records."
      />
      <Metrics
        items={[
          {
            label: 'PURCHASE ORDERS',
            value: formatCount(orders.length),
            detail: 'Orders on record',
            icon: 'file',
            tone: 'blue',
          },
          {
            label: 'PRODUCT PROPOSALS',
            value: formatCount(proposals.length),
            detail: 'Supplier offers',
            icon: 'clipboard',
            tone: 'teal',
          },
          {
            label: 'WAREHOUSE RECEIPTS',
            value: formatCount(countReceipts(orders)),
            detail: 'Receiving history',
            icon: 'truck',
            tone: 'green',
          },
          {
            label: 'WAREHOUSE RETURNS',
            value: formatCount(orders.reduce((total, order) => total + order.returns.length, 0)),
            detail: 'Reported returns',
            icon: 'box',
            tone: 'red',
          },
        ]}
      />
      <Panel
        className="srm-history-card"
        title="Recent Supplier Activity"
        badge={<Tag>READ-ONLY LOG</Tag>}
      >
        <Table
          className="srm-table-activity"
          columns={['DATE', 'ACTIVITY', 'DESCRIPTION', 'STATUS']}
        >
          {activity.map((event) => (
            <TableRow
              key={event.id}
              items={[
                dateLabel(event.at),
                event.kind,
                <TableCell primary={event.reference} secondary={event.text} />,
                <Tag>{event.status}</Tag>,
              ]}
            />
          ))}
          {!activity.length && <p className="sp-live-empty">No matching activity.</p>}
        </Table>
      </Panel>
      {sections.map(({ title, columns, rows }) => (
        <Panel title={title} key={title}>
          <Table className="srm-table-simple4" columns={columns}>
            {rows.map((row, i) => (
              <TableRow key={i} items={row} />
            ))}
            {!rows.length && <p className="sp-live-empty">No matching records.</p>}
          </Table>
        </Panel>
      ))}
    </div>
  )
}
