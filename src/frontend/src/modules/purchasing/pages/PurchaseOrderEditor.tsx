import { useState, useEffect, type FormEvent, type ReactNode } from 'react'
import { FieldError } from '../orders/FieldError'
import { invalidProps, type DraftErrors } from '../orders/fieldErrors'
import { OrderLinesEditor } from '../orders/OrderLinesEditor'
import { SavedDrafts } from '../orders/SavedDrafts'
import type { PageProps } from './pageTypes'
import type { DraftInput, PurchasingData } from '../types/domain'
import { Panel, Information, DefinitionList, Badge } from '../components/WorkspaceUI'
import {
  DraftValidationError,
  draftSubtotal,
  validateDraft,
  validateRealDraft,
} from '../utils/drafts'
import { createDraftInput, draftSaveFailure } from '../utils/draftForm'
import { saveThenRefresh } from '../utils/saveThenRefresh'
import { formatLkr } from '../utils/dashboard'
import { MAX_NOTES_LENGTH } from '../utils/purchaseOrderLimits'
import { businessToday } from '../utils/businessDate'
import { supplierName, warehouseName } from '../utils/workspace'

const demoStatus = 'Local demo draft - browser data is not shared.'

function describeReferences(data: PurchasingData, mode: 'demo' | 'real'): string {
  if (mode === 'demo')
    return 'Select a fictional supplier and the warehouse where goods would be received.'
  if (data.referenceChoicesAvailable === false)
    return 'The saved Draft is read-only until supplier and warehouse references are available.'
  if (data.referenceChoicesAreDevelopmentSample)
    return 'Choose registered accounts and active catalogue records to issue orders. Development samples can only be saved as drafts.'
  return 'Select references returned by the Purchasing API.'
}

/** Creates or edits a draft order (P04) in both modes. */
export function PurchaseOrderEditor(props: PageProps) {
  const { data, route, navigate, service, onChanged, onDirty, notify, mode = 'demo' } = props
  const [input, setInput] = useState<DraftInput>(() => createDraftInput(data, route))
  const [errors, setErrors] = useState<DraftErrors>({})
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  useEffect(() => {
    if (Object.keys(errors).length) document.getElementById('draft-errors')?.focus()
  }, [errors])
  const existing = data.orders.find((order) => order.id === route.orderId)
  const realReferencesMissing = mode === 'real' && data.referenceChoicesAvailable === false
  const update = (next: DraftInput) => {
    setInput(next)
    setDirty(true)
    onDirty(true)
  }
  const subtotal = draftSubtotal(input)
  const subtotalLabel = subtotal === null ? '—' : formatLkr(subtotal)
  const summaryItems: [string, ReactNode][] = [
    ['Items in order', input.lines.length],
    ['Supplier', input.supplierId ? supplierName(data, input.supplierId) : 'Not selected'],
    ['Destination', input.warehouseId ? warehouseName(data, input.warehouseId) : 'Not selected'],
    ...(mode === 'demo'
      ? ([
          ['Line subtotal', subtotalLabel],
          ['Other charges', 'Not calculated'],
        ] as [string, ReactNode][])
      : []),
  ]
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return
    const invalid = mode === 'real' ? validateRealDraft(input, data) : validateDraft(input, data)
    setErrors(invalid)
    if (Object.keys(invalid).length) {
      return
    }
    setSaving(true)
    try {
      const saveDraft = async () => {
        const saved = await service.saveDraft(input)
        onDirty(false)
        setDirty(false)
        return saved
      }
      const { result, refreshFailed } = await saveThenRefresh(saveDraft, onChanged)
      navigate(
        mode === 'real'
          ? { screen: 'P04', orderId: result.order.id }
          : { screen: 'P05', orderId: result.order.id },
      )
      notify({
        kind: 'success',
        label: 'DRAFT SAVED',
        title: mode === 'real' ? 'Draft saved' : 'Purchase order saved as a demo draft',
        message: (
          <>
            <p>
              <strong>{result.order.reference}</strong> - Draft
            </p>
            <p>No approval, issue, supplier notification, or stock update occurred.</p>
            {refreshFailed && (
              <p role="status">
                The draft was saved, but the list could not refresh. Use Retry to reload Purchasing
                data.
              </p>
            )}
            {mode === 'demo' && (
              <p>
                {result.storageWarning ??
                  'Saved in this browser only. This data is not shared with teammates.'}
              </p>
            )}
          </>
        ),
      })
    } catch (error) {
      if (error instanceof DraftValidationError) setErrors(error.errors)
      notify({ kind: 'error', ...draftSaveFailure(error) })
    } finally {
      setSaving(false)
    }
  }
  if (route.orderId && (!existing || existing.status !== 'Draft'))
    return (
      <Panel title="Draft editing unavailable">
        <p>
          {existing
            ? 'Only Draft records can be edited in this workflow.'
            : 'The selected order does not exist.'}
        </p>
        <button onClick={() => navigate({ screen: 'P04' })}>Back to drafts</button>
      </Panel>
    )
  const savedStatus = mode === 'real' ? 'Review the order before saving' : demoStatus
  return (
    <>
      {mode === 'real' && realReferencesMissing && (
        <Information title="Reference choices unavailable">
          <p>
            Saved Drafts can be reviewed, but the API cannot currently verify supplier, warehouse,
            and product choices. Creating or editing cannot be saved until the approved reference
            integration is available.
          </p>
        </Information>
      )}
      {mode === 'real' && (
        <SavedDrafts data={data} navigate={navigate} canCreateNew={!!route.orderId} />
      )}
      <form className="p-draft-form" onSubmit={save}>
        <ol className="p-editor-steps">
          <li>
            <span>1</span>Order information
          </li>
          <li>
            <span>2</span>Purchase order lines
          </li>
          <li>
            <span>3</span>Review and save
          </li>
        </ol>
        <Panel title="Order information" subtitle={describeReferences(data, mode)}>
          <div className="p-form-grid">
            <label className="p-form-label">
              Supplier *
              <select
                required
                disabled={realReferencesMissing}
                value={input.supplierId}
                {...invalidProps(errors, 'supplierId')}
                onChange={(event) => update({ ...input, supplierId: event.target.value })}
              >
                <option value="">Select a supplier</option>
                {data.suppliers.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <FieldError errors={errors} field="supplierId" />
            </label>
            <label className="p-form-label">
              Destination warehouse *
              <select
                required
                disabled={realReferencesMissing}
                value={input.warehouseId}
                {...invalidProps(errors, 'warehouseId')}
                onChange={(event) => update({ ...input, warehouseId: event.target.value })}
              >
                <option value="">Select a warehouse</option>
                {data.warehouses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              <FieldError errors={errors} field="warehouseId" />
            </label>
            <label className="p-form-label">
              Expected delivery
              <input
                type="date"
                min={mode === 'real' ? businessToday() : undefined}
                {...invalidProps(errors, 'expectedOn')}
                value={input.expectedOn}
                onChange={(event) => update({ ...input, expectedOn: event.target.value })}
              />
              <FieldError errors={errors} field="expectedOn" />
            </label>
            <label className="p-form-label">
              Purchase order reference
              <input
                readOnly
                value={
                  existing?.reference ??
                  (mode === 'real' ? 'Generated on save' : 'Generated on save - DEMO reference')
                }
              />
            </label>
            <label className="p-form-label">
              Order date
              <input readOnly value={existing?.createdOn ?? businessToday()} />
            </label>
            {mode === 'demo' && (
              <label className="p-form-label">
                Currency
                <input readOnly value="LKR - fictional demo prices" />
              </label>
            )}
          </div>
        </Panel>
        <div className="p01-columns p-editor-columns">
          <Panel
            title="Purchase order lines"
            subtitle={
              mode === 'real'
                ? 'Set quantities now. Enter unit prices when issuing the order.'
                : 'Demo input supports whole units and prices with at most two decimal places.'
            }
          >
            <OrderLinesEditor
              mode={mode}
              lines={input.lines}
              products={data.products}
              errors={errors}
              disabled={realReferencesMissing}
              onChange={(lines) => update({ ...input, lines })}
            />
            <FieldError errors={errors} field="lines" />
            <p className="p01-muted p-line-count">
              {input.lines.length} product line(s). This does not reserve inventory or validate
              supplier commitments.
            </p>
          </Panel>
          <Panel
            className="p-order-summary"
            title="Order summary"
            subtitle={
              mode === 'real'
                ? 'Review quantities and delivery requirements before saving.'
                : 'Review the local draft before saving.'
            }
          >
            <Badge>Draft</Badge>
            <DefinitionList items={summaryItems} />
            <div className="p-order-total">
              <h3>Estimated order total</h3>
              <strong>{mode === 'demo' ? subtotalLabel : 'Priced when issued'}</strong>
            </div>
            <p className="p01-muted">
              {mode === 'demo'
                ? 'Quantity x entered unit price only. Tax, freight and discounts are not included.'
                : 'Enter LKR prices when issuing an eligible draft in Order Management.'}
            </p>
          </Panel>
        </div>
        <div className="p01-columns p-editor-columns">
          <Panel
            title="Purchase notes"
            subtitle={
              mode === 'real'
                ? 'Optional note stored with this Draft.'
                : 'Optional local instructions for review.'
            }
          >
            <label className="p-form-label">
              <span className="p01-sr-only">Notes</span>
              <textarea
                placeholder="Add delivery instructions or purchasing notes…"
                maxLength={MAX_NOTES_LENGTH}
                {...invalidProps(errors, 'notes')}
                value={input.notes}
                onChange={(event) => update({ ...input, notes: event.target.value })}
              />
            </label>
            <FieldError errors={errors} field="notes" />
          </Panel>
          <Panel title="Before submitting">
            <ul className="p-checklist">
              <li>Complete supplier and destination details.</li>
              <li>
                {mode === 'real'
                  ? 'Check every product and quantity.'
                  : 'Verify prices and required quantities.'}
              </li>
              <li>
                {mode === 'real'
                  ? 'Save the draft first, then issue it in Order Management.'
                  : 'Approval is unavailable here. Saving creates or edits a Draft only.'}
              </li>
            </ul>
          </Panel>
        </div>
        {Object.keys(errors).length > 0 && (
          <div className="p-error-summary" id="draft-errors" tabIndex={-1} role="alert">
            <h2>Check the order details</h2>
            <ul>
              {Object.entries(errors).map(([key, message]) => (
                <li key={key}>{message}</li>
              ))}
            </ul>
          </div>
        )}
        <footer className="p01-panel p01-action-bar">
          <div>
            <h2>Draft purchase order</h2>
            <p>{dirty ? 'Unsaved changes' : savedStatus}</p>
          </div>
          <div className="p01-action-buttons">
            {mode === 'real' && (
              <button
                type="button"
                onClick={() => navigate({ screen: 'P05', orderId: existing?.id })}
              >
                Order Management
              </button>
            )}
            <button
              type="submit"
              className={mode === 'real' ? 'p01-primary' : undefined}
              disabled={saving || realReferencesMissing}
            >
              {saving ? 'Saving...' : 'Save draft'}
            </button>
            {mode === 'demo' && (
              <button type="button" className="p01-primary" disabled>
                Submit for approval →
              </button>
            )}
          </div>
        </footer>
      </form>
    </>
  )
}
