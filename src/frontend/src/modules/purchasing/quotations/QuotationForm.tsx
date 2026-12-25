import { useState, type FormEvent, type InputHTMLAttributes } from 'react'
import { SelectField } from '../components/WorkspaceUI'
import type { FieldErrors } from '../../../services/api/apiErrors'
import { PurchasingApiError } from '../services/realPurchasingService'
import type { PurchasingData, PurchasingQuotationDraft } from '../types/domain'
import {
  addQuotationLine,
  changeQuotationLine,
  toQuotationDraft,
  type QuotationLineForm,
} from '../utils/quotationForm'
import {
  CURRENCY_CODE_LENGTH,
  MAX_EXTERNAL_ID_LENGTH,
  MAX_QUOTATION_LINES,
  MAX_QUOTATION_NOTES_LENGTH,
  MAX_SUPPLIER_NAME_LENGTH,
  QUANTITY_STEP,
  UNIT_PRICE_STEP,
} from '../utils/quotationLimits'

/** The form for one quotation. The server repeats every check and returns an error for each wrong field. */
export function QuotationForm({
  initial,
  suppliers,
  products,
  onSave,
  onCancel,
}: {
  initial: PurchasingQuotationDraft
  suppliers: PurchasingData['suppliers']
  products: PurchasingData['products']
  onSave: (draft: PurchasingQuotationDraft) => Promise<void>
  onCancel: () => void
}) {
  const [form, setForm] = useState(initial)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const saveLabel = form.id ? 'Save changes' : 'Save quotation'

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setErrors({})
    setMessage('')
    try {
      await onSave(toQuotationDraft(form))
    } catch (error) {
      if (error instanceof PurchasingApiError && Object.keys(error.errors).length)
        setErrors(error.errors)
      else setMessage(error instanceof Error ? error.message : 'The quotation could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="p-quotation-form" onSubmit={(event) => void save(event)}>
      <fieldset className="p-preference-fields" disabled={saving}>
        {message && <p role="alert">{message}</p>}
        <SelectField
          label="Registered supplier"
          all="Enter manually"
          value={
            suppliers.some((item) => item.id === form.supplierExternalId)
              ? form.supplierExternalId
              : ''
          }
          options={suppliers.map((item) => ({ value: item.id, label: item.name }))}
          onChange={(id) => {
            const supplier = suppliers.find((item) => item.id === id)
            setForm({
              ...form,
              supplierExternalId: id,
              supplierNameSnapshot: supplier?.name ?? '',
            })
          }}
        />
        <div className="p-quotation-fields">
          <TextField
            label="External Supplier ID"
            value={form.supplierExternalId}
            required
            maxLength={MAX_EXTERNAL_ID_LENGTH}
            error={errors.supplierExternalId}
            onChange={(value) => setForm({ ...form, supplierExternalId: value })}
          />
          <TextField
            label="Supplier name on quotation"
            value={form.supplierNameSnapshot}
            required
            maxLength={MAX_SUPPLIER_NAME_LENGTH}
            error={errors.supplierNameSnapshot}
            onChange={(value) => setForm({ ...form, supplierNameSnapshot: value })}
          />
          <TextField
            label="Supplier quotation reference"
            value={form.externalQuotationReference ?? ''}
            maxLength={MAX_EXTERNAL_ID_LENGTH}
            error={errors.externalQuotationReference}
            onChange={(value) => setForm({ ...form, externalQuotationReference: value })}
          />
          <TextField
            label="Quotation date"
            type="date"
            value={form.quotationDate}
            required
            error={errors.quotationDate}
            onChange={(value) => setForm({ ...form, quotationDate: value })}
          />
          <TextField
            label="Valid from"
            type="date"
            value={form.validFrom ?? ''}
            error={errors.validFrom}
            onChange={(value) => setForm({ ...form, validFrom: value })}
          />
          <TextField
            label="Valid until"
            type="date"
            value={form.validUntil ?? ''}
            error={errors.validUntil}
            onChange={(value) => setForm({ ...form, validUntil: value })}
          />
          <TextField
            label="Currency code"
            value={form.currencyCode}
            required
            minLength={CURRENCY_CODE_LENGTH}
            maxLength={CURRENCY_CODE_LENGTH}
            pattern="[A-Za-z]{3}"
            error={errors.currencyCode}
            onChange={(value) => setForm({ ...form, currencyCode: value.toUpperCase() })}
          />
        </div>
        <label className="p-form-label">
          Quotation notes
          <textarea
            value={form.notes ?? ''}
            maxLength={MAX_QUOTATION_NOTES_LENGTH}
            onChange={(event) => setForm({ ...form, notes: event.target.value })}
          />
        </label>
        <h3>Quoted product lines</h3>
        {errors.lines && <p role="alert">{errors.lines.join(' ')}</p>}
        {form.lines.map((line, index) => (
          <QuotationLineFields
            key={index}
            index={index}
            line={line}
            products={products}
            errors={errors}
            onChange={(change) => setForm(changeQuotationLine(form, index, change))}
            onRemove={
              form.lines.length > 1
                ? () =>
                    setForm({ ...form, lines: form.lines.filter((_, other) => other !== index) })
                : undefined
            }
          />
        ))}
        <div className="p-inline-actions">
          <button
            type="button"
            disabled={form.lines.length >= MAX_QUOTATION_LINES}
            onClick={() => setForm(addQuotationLine(form))}
          >
            Add product line
          </button>
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="p01-primary" disabled={saving}>
            {saving ? 'Saving…' : saveLabel}
          </button>
        </div>
      </fieldset>
    </form>
  )
}

function QuotationLineFields({
  index,
  line,
  products,
  errors,
  onChange,
  onRemove,
}: {
  index: number
  line: QuotationLineForm
  products: PurchasingData['products']
  errors: FieldErrors
  onChange: (change: Partial<QuotationLineForm>) => void
  /** Missing for the last line, because a quotation needs at least one. */
  onRemove?: () => void
}) {
  return (
    <fieldset className="p-quotation-line">
      <legend>Product line {index + 1}</legend>
      <SelectField
        label={`Catalog product ${index + 1}`}
        all="Enter manually"
        value={
          products.some((item) => item.id === line.productExternalId) ? line.productExternalId : ''
        }
        options={products.map((item) => ({
          value: item.id,
          label: item.name + ' · ' + item.sku,
        }))}
        onChange={(id) => {
          const product = products.find((item) => item.id === id)
          onChange({
            productExternalId: id,
            productCodeSnapshot: product?.sku ?? '',
            productNameSnapshot: product?.name ?? '',
            unitSnapshot: product?.unit ?? '',
          })
        }}
      />
      <div className="p-quotation-fields">
        <TextField
          id={`quotation-line-${index}-product-id`}
          label="External product ID"
          value={line.productExternalId}
          required
          error={errors[`lines[${index}].productExternalId`]}
          onChange={(value) => onChange({ productExternalId: value })}
        />
        <TextField
          id={`quotation-line-${index}-product-code`}
          label="Product code on quote"
          value={line.productCodeSnapshot}
          required
          error={errors[`lines[${index}].productCodeSnapshot`]}
          onChange={(value) => onChange({ productCodeSnapshot: value })}
        />
        <TextField
          id={`quotation-line-${index}-product-name`}
          label="Product name on quote"
          value={line.productNameSnapshot}
          required
          error={errors[`lines[${index}].productNameSnapshot`]}
          onChange={(value) => onChange({ productNameSnapshot: value })}
        />
        <TextField
          id={`quotation-line-${index}-unit`}
          label="Quoted unit"
          value={line.unitSnapshot}
          required
          error={errors[`lines[${index}].unitSnapshot`]}
          onChange={(value) => onChange({ unitSnapshot: value })}
        />
        <TextField
          id={`quotation-line-${index}-quantity`}
          label="Quoted quantity"
          type="number"
          min={QUANTITY_STEP}
          step={QUANTITY_STEP}
          value={line.quotedQuantity}
          required
          error={errors[`lines[${index}].quotedQuantity`]}
          onChange={(value) => onChange({ quotedQuantity: value })}
        />
        <TextField
          id={`quotation-line-${index}-price`}
          label="Unit price"
          type="number"
          min="0"
          step={UNIT_PRICE_STEP}
          value={line.unitPrice}
          required
          error={errors[`lines[${index}].unitPrice`]}
          onChange={(value) => onChange({ unitPrice: value })}
        />
        <TextField
          id={`quotation-line-${index}-available`}
          label="Available quantity (blank if not stated)"
          type="number"
          min="0"
          step={QUANTITY_STEP}
          value={line.availableQuantity ?? ''}
          error={errors[`lines[${index}].availableQuantity`]}
          onChange={(value) => onChange({ availableQuantity: value })}
        />
      </div>
      {onRemove && (
        <button type="button" onClick={onRemove}>
          Remove line
        </button>
      )}
    </fieldset>
  )
}

function TextField({
  id: suppliedId,
  label,
  value,
  onChange,
  type = 'text',
  error,
  ...inputProps
}: {
  id?: string
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
  error?: string[]
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>) {
  const id = suppliedId ?? `quotation-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
  const errorId = error?.length ? `${id}-error` : undefined
  return (
    <label className="p-form-label" htmlFor={id}>
      {label}
      <input
        {...inputProps}
        id={id}
        type={type}
        value={value}
        aria-invalid={Boolean(errorId)}
        aria-describedby={errorId}
        onChange={(event) => onChange(event.target.value)}
      />
      {errorId && (
        <span className="p-field-error" id={errorId}>
          {error!.join(' ')}
        </span>
      )}
    </label>
  )
}
