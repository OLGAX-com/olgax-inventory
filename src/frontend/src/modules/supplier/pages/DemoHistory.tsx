import { PageIcon } from '../components/ui/PageIcon'
import {
  Banner,
  Metrics,
  Panel,
  Table,
  TableCell,
  TableRow,
  Tag,
} from '../components/ui/SupplierUI'
import { deliveryHistory, orderHistory, sampleActivity } from '../data/demo/history'
import { proposalTone, sampleProposals } from '../data/demo/proposals'
import { match } from '../services/presentation'

/** Demo version of the History page. All rows are fixed sample records. */
export function DemoHistory({ search = '' }: { search?: string }) {
  return (
    <div className="srm-page srm-history">
      <div className="srm-floating-badge">VIEW ONLY</div>
      <Banner
        icon="lock"
        title="Historical records are for viewing only no editing or status changes."
        subtitle="Review dates, quantities and outcomes. Records shown below are illustrative; no popup windows or actions are attached."
      />
      <Metrics
        items={[
          {
            label: 'PURCHASE ORDERS',
            value: '07',
            detail: 'Manager requests on record',
            icon: 'file',
            tone: 'blue',
          },
          {
            label: 'PRODUCT PROPOSALS',
            value: '07',
            detail: 'Supplier product offers',
            icon: 'clipboard',
            tone: 'teal',
          },
          {
            label: 'WAREHOUSE DELIVERIES',
            value: '04',
            detail: 'Dispatch and receipt history',
            icon: 'truck',
            tone: 'green',
          },
          {
            label: 'WAREHOUSE RETURNS',
            value: '02',
            detail: 'Damage / expiry reported',
            icon: 'history',
            tone: 'red',
          },
        ]}
      />
      <Panel
        className="srm-history-card"
        title="Recent Supplier Activity"
        subtitle="Chronological record across purchase orders, proposals, warehouse deliveries and returns."
        badge={<Tag>READ-ONLY LOG</Tag>}
      >
        <Table
          className="srm-table-activity"
          columns={['DATE', 'RECORD / CATEGORY', 'EVENT SUMMARY', 'CURRENT STATUS']}
        >
          {sampleActivity
            .filter((record) => match(search, ...record))
            .map(([date, id, kind, summary, status, tone]) => (
              <TableRow
                key={id}
                items={[
                  date,
                  <TableCell primary={id} secondary={kind} />,
                  summary,
                  <Tag tone={tone}>{status}</Tag>,
                ]}
              />
            ))}
        </Table>
        <p className="srm-table-foot">
          Newest records first · All entries are static sample history · No row actions or popups
        </p>
      </Panel>
      <Panel
        title="Purchase Order History"
        subtitle="Order requests issued by Purchasing Manager and supplier responses."
        badge={<Tag>PURCHASER ISSUED</Tag>}
      >
        <Table
          className="srm-table-simple4"
          columns={['ORDER ID', 'PRODUCT / REQUEST', 'ORDER DUE', 'STATUS']}
        >
          {orderHistory.map(([id, product, due, status, tone]) => (
            <TableRow
              key={id}
              items={[<strong>{id}</strong>, product, due, <Tag tone={tone}>{status}</Tag>]}
            />
          ))}
        </Table>
      </Panel>
      <Panel
        title="Product Proposal History"
        subtitle="New product suggestions submitted to Purchasing Manager."
        badge={<Tag>SUPPLIER OFFERS</Tag>}
      >
        <Table
          className="srm-table-simple4"
          columns={['PROPOSAL ID', 'PRODUCT / SKU', 'PROPOSED PRICE', 'BUYER DECISION']}
        >
          {sampleProposals.map((proposal) => (
            <TableRow
              key={proposal.id}
              items={[
                <strong>{proposal.id}</strong>,
                proposal.name,
                proposal.price,
                <Tag tone={proposalTone(proposal.status)}>{proposal.status}</Tag>,
              ]}
            />
          ))}
        </Table>
      </Panel>
      <div className="srm-half-grid">
        <Panel
          title="Warehouse Delivery History"
          subtitle="Goods supplied directly to Central Warehouse."
        >
          <Table
            className="srm-table-delivery-history"
            columns={['DELIVERY ID', 'PRODUCT / RECEIVED', 'QTY', 'RESULT']}
          >
            {deliveryHistory.map(([id, product, qty, result, tone]) => (
              <TableRow
                key={id}
                items={[<strong>{id}</strong>, product, qty, <Tag tone={tone}>{result}</Tag>]}
              />
            ))}
          </Table>
        </Panel>
        <Panel
          title="Warehouse Return History"
          subtitle="Damage and expiry cases sent back to supplier."
        >
          <div className="srm-history-returns">
            <div>
              <strong>RET-033</strong>
              <Tag tone="red">DAMAGED</Tag>
              <p>Yogurt Cups · 8 units</p>
              <small>Supplier review pending</small>
            </div>
            <div>
              <strong>RET-031</strong>
              <Tag tone="orange">EXPIRED</Tag>
              <p>Fruit Juice 1L · 5 units</p>
              <small>Awaiting pickup</small>
            </div>
            <small>Inspection confirmed by Central Warehouse.</small>
          </div>
        </Panel>
      </div>
      <div className="srm-bottom-tip">
        <PageIcon name="lock" />
        <span>
          History is read-only · No edit, submit, status update or popup actions · Sample records
          only
        </span>
      </div>
    </div>
  )
}
