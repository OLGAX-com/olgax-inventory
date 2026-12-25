import { useState } from 'react'
import type { PageProps } from './pageTypes'
import {
  Metrics,
  Panel,
  SearchField,
  SelectField,
  RecordList,
  RecordButton,
  DefinitionList,
  Information,
  ActionBar,
} from '../components/WorkspaceUI'
import { findProduct, supplierName, warehouseName } from '../utils/workspace'
import { MAX_NOTES_LENGTH } from '../utils/purchaseOrderLimits'

export function ProposalsPage(props: PageProps) {
  const { data, route, navigate, search, onSearch } = props
  const [source, setSource] = useState('')
  const [status, setStatus] = useState('')
  const [urgency, setUrgency] = useState('')
  const [selectedId, setSelectedId] = useState(route.proposalId ?? '')
  const records = data.proposals.filter(
    (proposal) =>
      (!source || proposal.source === source) &&
      (!status || proposal.state === status) &&
      (!urgency || proposal.urgency === urgency) &&
      (!route.productId || proposal.productId === route.productId) &&
      `${proposal.id} ${findProduct(data, proposal.productId)?.name} ${proposal.supplierId ? supplierName(data, proposal.supplierId) : ''}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  const selected = records.find((item) => item.id === selectedId) ?? records[0]
  const product = selected && findProduct(data, selected.productId)
  const context = selected
    ? {
        productId: selected.productId,
        warehouseId: selected.warehouseId,
        supplierId: selected.supplierId ?? undefined,
        proposalId: selected.id,
      }
    : {}
  return (
    <>
      <Metrics
        items={[
          {
            label: 'Replenishment suggestions',
            value: data.proposals.filter((item) => item.source === 'Suggestion').length,
            note: 'Fixture recommendations, not computed demand',
          },
          {
            label: 'Supplier proposals',
            value: data.proposals.filter((item) => item.source === 'Supplier proposal').length,
            note: 'Fictional supplier offers',
          },
          {
            label: 'Awaiting review',
            value: data.proposals.filter(
              (item) => item.state === 'Pending' || item.state === 'Under review',
            ).length,
            note: 'Unapproved supplier proposals',
          },
        ]}
      />
      <div className="p-filter-bar">
        <SearchField
          label="Search proposals"
          placeholder="Search proposal / item"
          value={search}
          onChange={onSearch}
        />
        <SelectField
          label="Source"
          value={source}
          onChange={setSource}
          options={['Suggestion', 'Supplier proposal'].map((value) => ({ value, label: value }))}
        />
        <SelectField
          label="Proposal status"
          value={status}
          onChange={setStatus}
          options={['Suggested', 'Pending', 'Under review'].map((value) => ({
            value,
            label: value,
          }))}
        />
        <SelectField
          label="Urgency"
          value={urgency}
          onChange={setUrgency}
          options={['High', 'Normal'].map((value) => ({ value, label: value }))}
        />
      </div>
      {route.productId && (
        <p className="p-context-note">
          Showing proposals for {findProduct(data, route.productId)?.name ?? 'the selected product'}
          . <button onClick={() => navigate({ screen: 'P07' })}>Show all proposals</button>
        </p>
      )}
      <div className="p01-columns p-two-column">
        <Panel
          title="Suggestions and supplier proposals"
          subtitle="Review shortage evidence and supplier offers before preparing a draft."
        >
          <RecordList
            key={[search, source, status, urgency].join('|')}
            records={records}
            render={(proposal) => (
              <RecordButton
                selected={proposal.id === selected?.id}
                title={`${proposal.id} - ${findProduct(data, proposal.productId)?.name}`}
                note={`${proposal.source} - ${proposal.supplierId ? supplierName(data, proposal.supplierId) : warehouseName(data, proposal.warehouseId)}`}
                status={proposal.state}
                onClick={() => setSelectedId(proposal.id)}
              />
            )}
          />
          <Information title="Before accepting a suggestion">
            <p>
              Check warehouse evidence and existing orders. Suggested quantities are not calculated.
            </p>
            <p>
              Preparing a draft does not accept a proposal, approve a purchase, or notify a
              supplier.
            </p>
          </Information>
        </Panel>
        <Panel title="Selected proposal" subtitle={selected?.id ?? 'No selected proposal'}>
          {selected && product ? (
            <>
              <DefinitionList
                items={[
                  [
                    'Origin',
                    selected.supplierId ? supplierName(data, selected.supplierId) : selected.source,
                  ],
                  ['Proposed product', `${product.name} - ${product.sku}`],
                  ['Destination', warehouseName(data, selected.warehouseId)],
                  [
                    'Proposed quantity',
                    selected.quantity === null
                      ? 'Requires purchasing review'
                      : `${selected.quantity} ${product.unit}(s) - fixture proposal`,
                  ],
                  ['Approval status', 'Not approved'],
                  ['Evidence', selected.note],
                ]}
              />
              <button
                className="p01-primary"
                onClick={() => navigate({ screen: 'P04', ...context })}
              >
                Prepare purchase draft
              </button>
              <ReviewNote key={selected.id} proposalId={selected.id} {...props} />
              <p className="p-caution">
                Proposal acceptance and rejection require agreed rules and backend permissions.
              </p>
              <div className="p-inline-actions">
                <button disabled>Accept proposal</button>
                <button disabled>Reject proposal</button>
              </div>
            </>
          ) : (
            <p className="p01-empty">No proposal selected.</p>
          )}
        </Panel>
      </div>
      <ActionBar
        title="Evaluate replenishment recommendations"
        note="Only local notes and draft preparation are supported."
      >
        <button disabled={!selected} onClick={() => navigate({ screen: 'P06', ...context })}>
          Compare suppliers
        </button>
        <button
          disabled={!selected}
          className="p01-primary"
          onClick={() => navigate({ screen: 'P04', ...context })}
        >
          Review proposed PO
        </button>
      </ActionBar>
    </>
  )
}
function ReviewNote({
  proposalId,
  data,
  service,
  onChanged,
  notify,
}: PageProps & { proposalId: string }) {
  const [note, setNote] = useState(data.reviewNotes[proposalId] ?? '')
  const [saving, setSaving] = useState(false)
  const save = async () => {
    setSaving(true)
    try {
      await service.saveReviewNote(proposalId, note)
      await onChanged()
      notify({
        kind: 'success',
        title: 'Review note saved locally',
        message: 'This personal demo note does not change proposal status or notify a supplier.',
      })
    } catch (error) {
      notify({
        kind: 'error',
        title: 'Could not save review note',
        message: error instanceof Error ? error.message : 'Please retry.',
      })
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="p-review-note">
      <label className="p-form-label">
        Local review note
        <textarea
          value={note}
          maxLength={MAX_NOTES_LENGTH}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <button disabled={saving} onClick={save}>
        {saving ? 'Saving...' : 'Save review note'}
      </button>
    </div>
  )
}
