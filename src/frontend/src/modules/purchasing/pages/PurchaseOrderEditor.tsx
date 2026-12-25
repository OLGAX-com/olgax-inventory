import { useState, useEffect, type FormEvent, type ReactNode } from 'react'
import type { PageProps } from './pageTypes'
import type { DraftInput } from '../types/domain'
import { Panel, Information, DefinitionList, Badge } from '../components/WorkspaceUI'
import {
  DraftValidationError,
  draftSubtotal,
  priceToCents,
  validateDraft,
  validateRealDraft,
} from '../utils/drafts'
import { formatLkr } from '../utils/dashboard'
import {
  MAX_NOTES_LENGTH,
  MAX_ORDER_LINES,
  MAX_QUANTITY,
  MIN_QUANTITY,
} from '../utils/purchaseOrderLimits'
import { businessToday } from '../utils/businessDate'
import { supplierName, warehouseName } from '../utils/workspace'

function initialDraft({ data, route }: PageProps): DraftInput {
  const order = data.orders.find((item) => item.id === route.orderId)
  if (order)
    return {
      id: order.id,
      supplierId: order.supplierId,
      warehouseId: order.warehouseId,
      expectedOn: order.expectedOn,
      notes: order.notes,
      sourceReference: order.sourceReference,
      lines: order.lines.map((line) => ({
        productId: line.productId,
        quantity: String(line.quantity),
        unitPriceLkr: line.unitPriceLkr,
      })),
    }
  const offer = data.offers.find((item) => item.id === route.offerId)
  const proposal = data.proposals.find((item) => item.id === route.proposalId)
  const product = data.products.find(
    (item) => item.id === (offer?.productId ?? route.productId ?? proposal?.productId),
  )
  const source = proposal?.id ?? route.alertId
  return {
    supplierId: offer?.supplierId ?? route.supplierId ?? proposal?.supplierId ?? '',
    warehouseId: route.warehouseId ?? proposal?.warehouseId ?? '',
    expectedOn: '',
    notes: source
      ? `Prepared for review from ${source}. No proposal accepted and no order approved.`
      : '',
    sourceReference: source,
    lines: [
      {
        productId: product?.id ?? '',
        quantity: proposal?.quantity ? String(proposal.quantity) : '1',
        unitPriceLkr: offer?.unitPriceLkr ?? '',
      },
    ],
  }
}
export function PurchaseOrderEditor(props: PageProps) {
  const { data, route, navigate, service, onChanged, onDirty, notify, mode = 'demo' } = props
  const [input, setInput] = useState<DraftInput>(() => initialDraft(props))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  useEffect(() => {
    if (Object.keys(errors).length) document.getElementById('draft-errors')?.focus()
  }, [errors])
  const invalidProps = (key: string) => ({
    'aria-invalid': !!errors[key],
    'aria-describedby': errors[key] ? `error-${key}` : undefined,
  })
  const existing = data.orders.find((order) => order.id === route.orderId)
  const realReferencesMissing = mode === 'real' && data.referenceChoicesAvailable === false
  const update = (next: DraftInput) => {
    setInput(next)
    setDirty(true)
    onDirty(true)
  }
  const updateLine = (
    index: number,
    field: 'productId' | 'quantity' | 'unitPriceLkr',
    value: string,
  ) =>
    update({
      ...input,
      lines: input.lines.map((line, i) => (i === index ? { ...line, [field]: value } : line)),
    })
  const subtotal = draftSubtotal(input)
  const summaryItems: [string, ReactNode][] = [
    ['Items in order', input.lines.length],
    ['Supplier', input.supplierId ? supplierName(data, input.supplierId) : 'Not selected'],
    ['Destination', input.warehouseId ? warehouseName(data, input.warehouseId) : 'Not selected'],
    ...(mode === 'demo'
      ? ([
          ['Line subtotal', subtotal === null ? '-' : formatLkr(subtotal)],
          ['Other charges', 'Not calculated'],
          ['Final payable total', 'Priced when issued'],
        ] as [string, ReactNode][])
      : ([['Financial values', 'Priced when issued']] as [string, ReactNode][])),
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
      const result = await service.saveDraft(input)
      onDirty(false)
      setDirty(false)
      let refreshFailed = false
      try {
        await onChanged()
      } catch {
        refreshFailed = true
      }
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
      notify({
        kind: 'error',
        label: 'VALIDATION REQUIRED',
        title: 'Check the order details',
        message: error instanceof Error ? error.message : 'Could not save this draft.',
      })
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
  const error = (key: string) =>
    errors[key] ? (
      <small className="p-field-error" id={`error-${key}`}>
        {errors[key]}
      </small>
    ) : null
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
        <Panel
          title="Saved draft orders"
          subtitle="Your Drafts are loaded from the Purchasing API and scoped to your account."
        >
          <div className="p-draft-list">
            {data.orders.length === 0 ? (
              <p>No saved Drafts yet.</p>
            ) : (
              data.orders.map((order) => (
                <article key={order.id}>
                  <div>
                    <strong>{order.reference}</strong>
                    <span>
                      {order.supplierId
                        ? supplierName(data, order.supplierId)
                        : 'Supplier unavailable'}{' '}
                      · {order.lines.length} line(s)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate({ screen: 'P04', orderId: order.id })}
                  >
                    Edit draft
                  </button>
                </article>
              ))
            )}
            {route.orderId && (
              <button type="button" onClick={() => navigate({ screen: 'P04' })}>
                Create a new draft
              </button>
            )}
          </div>
        </Panel>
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
        <Panel
          title="Order information"
          subtitle={
            mode === 'real'
              ? data.referenceChoicesAvailable === false
                ? 'The saved Draft is read-only until supplier and warehouse references are available.'
                : data.referenceChoicesAreDevelopmentSample
                  ? 'Choose registered accounts and active catalogue records to issue orders. Development samples can only be saved as drafts.'
                  : 'Select references returned by the Purchasing API.'
              : 'Select a fictional supplier and the warehouse where goods would be received.'
          }
        >
          <div className="p-form-grid">
            <label className="p-form-label">
              Supplier *
              <select
                required
                disabled={realReferencesMissing}
                value={input.supplierId}
                {...invalidProps('supplierId')}
                onChange={(event) => update({ ...input, supplierId: event.target.value })}
              >
                <option value="">Select a supplier</option>
                {data.suppliers.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              {error('supplierId')}
            </label>
            <label className="p-form-label">
              Destination warehouse *
              <select
                required
                disabled={realReferencesMissing}
                value={input.warehouseId}
                {...invalidProps('warehouseId')}
                onChange={(event) => update({ ...input, warehouseId: event.target.value })}
              >
                <option value="">Select a warehouse</option>
                {data.warehouses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
              {error('warehouseId')}
            </label>
            <label className="p-form-label">
              Expected delivery
              <input
                type="date"
                min={mode === 'real' ? businessToday() : undefined}
                {...invalidProps('expectedOn')}
                value={input.expectedOn}
                onChange={(event) => update({ ...input, expectedOn: event.target.value })}
              />
              {error('expectedOn')}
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
            <div className="p-editor-toolbar">
              <button
                type="button"
                disabled={realReferencesMissing || input.lines.length >= MAX_ORDER_LINES}
                onClick={() =>
                  update({
                    ...input,
                    lines: [...input.lines, { productId: '', quantity: '1', unitPriceLkr: '' }],
                  })
                }
              >
                + Add product
              </button>
            </div>
            <div className="p-line-header" aria-hidden="true">
              <span>PRODUCT / SKU</span>
              <span>QTY</span>
              {mode === 'demo' && (
                <>
                  <span>UNIT PRICE (LKR)</span>
                  <span>LINE SUBTOTAL</span>
                </>
              )}
              <span />
            </div>
            <ol className="p-edit-lines">
              {input.lines.map((line, index) => {
                const cents = priceToCents(line.unitPriceLkr)
                const quantity = Number(line.quantity)
                return (
                  <li key={index}>
                    <label className="p-form-label">
                      <span className="p01-sr-only">Product line {index + 1}</span>
                      <select
                        required
                        disabled={realReferencesMissing}
                        aria-label={`Product line ${index + 1}`}
                        {...invalidProps(`lines.${index}.productId`)}
                        value={line.productId}
                        onChange={(event) => updateLine(index, 'productId', event.target.value)}
                      >
                        <option value="">Select product</option>
                        {data.products.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.name} - {product.sku} / {product.unit}
                            {mode === 'real' && product.id.startsWith('prd-')
                              ? ' (draft only)'
                              : ''}
                          </option>
                        ))}
                      </select>
                      {error(`lines.${index}.productId`)}
                    </label>
                    <label className="p-form-label">
                      <span className="p01-sr-only">Quantity line {index + 1}</span>
                      <input
                        required
                        type="number"
                        min={MIN_QUANTITY}
                        max={MAX_QUANTITY}
                        step="1"
                        aria-label={`Quantity line ${index + 1}`}
                        {...invalidProps(`lines.${index}.quantity`)}
                        value={line.quantity}
                        onChange={(event) => updateLine(index, 'quantity', event.target.value)}
                      />
                      {error(`lines.${index}.quantity`)}
                    </label>
                    {mode === 'demo' && (
                      <>
                        <label className="p-form-label">
                          <span className="p01-sr-only">Unit price line {index + 1}</span>
                          <input
                            required
                            type="text"
                            inputMode="decimal"
                            pattern="[0-9]+([.][0-9]{1,2})?"
                            aria-label={`Unit price line ${index + 1}`}
                            {...invalidProps(`lines.${index}.unitPriceLkr`)}
                            placeholder="Enter price"
                            value={line.unitPriceLkr}
                            onChange={(event) =>
                              updateLine(index, 'unitPriceLkr', event.target.value)
                            }
                          />
                          {error(`lines.${index}.unitPriceLkr`)}
                        </label>
                        <output aria-label={`Line ${index + 1} subtotal`}>
                          {cents !== null &&
                          Number.isSafeInteger(quantity) &&
                          quantity > 0 &&
                          Number.isSafeInteger(quantity * cents)
                            ? formatLkr((cents * quantity) / 100)
                            : '-'}
                        </output>
                      </>
                    )}
                    <button
                      type="button"
                      aria-label={`Remove line ${index + 1}`}
                      disabled={realReferencesMissing || input.lines.length === 1}
                      onClick={() =>
                        update({ ...input, lines: input.lines.filter((_, i) => i !== index) })
                      }
                    >
                      x
                    </button>
                  </li>
                )
              })}
            </ol>
            {error('lines')}
            <p className="p01-muted">
              {input.lines.length} product line(s). This does not reserve inventory or validate
              supplier commitments.
            </p>
          </Panel>
          <Panel
            title="Order summary"
            subtitle={
              mode === 'real'
                ? 'Review quantities and delivery requirements before saving.'
                : 'Review the local draft before saving.'
            }
          >
            <Badge>Draft</Badge>
            <DefinitionList items={summaryItems} />
            {mode === 'demo' ? (
              <Information title="Demo subtotal only">
                <p>
                  Quantity x entered unit price is shown for review. No tax, freight, discount, or
                  final money policy is implied (TBD-12).
                </p>
              </Information>
            ) : (
              <Information title="Pricing on issue">
                <p>Enter LKR prices when issuing an eligible draft in Order Management.</p>
              </Information>
            )}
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
              Notes
              <textarea
                maxLength={MAX_NOTES_LENGTH}
                {...invalidProps('notes')}
                value={input.notes}
                onChange={(event) => update({ ...input, notes: event.target.value })}
              />
            </label>
            {error('notes')}
          </Panel>
          <Panel title="Before submitting">
            <p>Complete supplier, destination and product quantities.</p>
            <p className="p-caution">
              {mode === 'real'
                ? 'Save the draft first. Open Order Management to review and issue it to a registered supplier.'
                : 'Approval and issue remain unavailable. Saving creates or edits a Draft only.'}
            </p>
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
            <p>
              {dirty
                ? 'Unsaved changes'
                : mode === 'real'
                  ? 'Review the order before saving'
                  : 'Local demo draft - browser data is not shared.'}
            </p>
          </div>
          <div className="p01-action-buttons">
            <button
              type="submit"
              className="p01-primary"
              disabled={saving || realReferencesMissing}
            >
              {saving ? 'Saving...' : 'Save draft'}
            </button>
            {mode === 'real' ? (
              <button
                type="button"
                onClick={() => navigate({ screen: 'P05', orderId: existing?.id })}
              >
                Order Management
              </button>
            ) : (
              <button type="button" disabled>
                Submit for approval
              </button>
            )}
          </div>
        </footer>
      </form>
    </>
  )
}
