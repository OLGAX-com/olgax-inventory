import { useId, useState, type FormEvent } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import type { AdminProductService, CatalogSnapshot } from '../types/productTypes'
import type { CatalogReference, ReferenceInput, ReferenceKind } from '../types/referenceTypes'
import { measurementTypes, referenceLabels } from '../types/referenceTypes'
import {
  emptyReferenceInput,
  linkedProducts,
  ReferenceValidationError,
  referenceInput,
  validateReference,
} from '../utils/references'
import { AccessErrors, AccessField, AdminDialog } from './AccessUI'
import { AdminIcon } from './AdminIcon'

export function ReferenceForm({
  kind,
  record,
  data,
  service,
  theme,
  onClose,
  onSaved,
}: {
  kind: ReferenceKind
  record?: CatalogReference
  data: CatalogSnapshot
  service: AdminProductService
  theme: DashboardTheme
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [input, setInput] = useState<ReferenceInput>(() =>
    record ? referenceInput(record) : { ...emptyReferenceInput },
  )
  const [errors, setErrors] = useState<Record<string, string>>({}),
    [saving, setSaving] = useState(false)
  const id = useId(),
    label = referenceLabels[kind],
    unit = kind === 'units'
  const change = (key: keyof ReferenceInput, value: string) => {
    setInput((previous) => ({ ...previous, [key]: value }))
    setErrors({})
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (saving) return
    const invalid = validateReference(kind, input, data, record?.id)
    if (Object.keys(invalid).length) {
      setErrors(invalid)
      return
    }
    setSaving(true)
    setErrors({})
    try {
      if (record) await service.updateReference(kind, record.id, input)
      else await service.createReference(kind, input)
      await onSaved()
      onClose()
    } catch (error) {
      setErrors(
        error instanceof ReferenceValidationError
          ? error.fields
          : { form: error instanceof Error ? error.message : 'Could not save this reference.' },
      )
    } finally {
      setSaving(false)
    }
  }
  return (
    <AdminDialog
      title={`${record ? 'Edit' : 'Add'} ${label}`}
      subtitle={
        record
          ? service.mode === 'real'
            ? `Edit this ${label.toLowerCase()} reference.`
            : 'Edit this fictional catalog reference. Changes stay in memory.'
          : unit
            ? 'Define a unit of measure for product records.'
            : kind === 'categories'
              ? 'Create a standardized product category.'
              : 'Create a brand independent of its supplier.'
      }
      onClose={onClose}
      className={`av-reference-form av-reference-form--${kind}`}
    >
      <form noValidate onSubmit={submit}>
        <div className="av-reference-fields">
          <AccessField
            label={`${label} Name`}
            required
            value={input.name}
            maxLength={120}
            autoFocus
            placeholder={unit ? 'e.g. Gram' : `Enter ${label.toLowerCase()} name`}
            error={errors.name}
            onChange={(value) => change('name', value)}
          />
          <AccessField
            label={`${label} Code`}
            required
            value={input.code}
            maxLength={32}
            placeholder={unit ? 'e.g. g' : `Unique ${label.toLowerCase()} code`}
            error={errors.code}
            onChange={(value) => change('code', value)}
          />
          {unit ? (
            <>
              <AccessField
                label="Measurement Type"
                required
                value={input.measurementType}
                error={errors.measurementType}
                onChange={(value) => change('measurementType', value)}
              >
                <option value="">Count, Weight, Volume, Packaging</option>
                {measurementTypes.map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </AccessField>
              <AccessField
                label="Conversion (optional)"
                value={input.conversion}
                maxLength={160}
                placeholder="Standard or product-specific conversion"
                error={errors.conversion}
                onChange={(value) => change('conversion', value)}
              />
            </>
          ) : (
            <AccessField
              label="Description (optional)"
              value={input.description}
              maxLength={300}
              placeholder={`Describe this ${label.toLowerCase()}`}
              error={errors.description}
              onChange={(value) => change('description', value)}
            />
          )}
        </div>
        <fieldset
          className="av-reference-status"
          aria-describedby={`${id}-status-help${errors.status ? ` ${id}-status-error` : ''}`}
          aria-invalid={errors.status ? true : undefined}
        >
          <legend>Status</legend>
          <div>
            {(['Inactive', 'Active'] as const).map((status) => (
              <label key={status} className={input.status === status ? 'is-selected' : ''}>
                <input
                  type="radio"
                  name={`${id}-status`}
                  value={status}
                  checked={input.status === status}
                  onChange={() => change('status', status)}
                />
                <AdminIcon
                  name={input.status === status ? 'referenceRadioSelected' : 'referenceRadioEmpty'}
                  theme={theme}
                />
                <span>{status}</span>
              </label>
            ))}
          </div>
          <p id={`${id}-status-help`}>
            {record && linkedProducts(data, kind, record.id).length
              ? 'Linked to products; deactivation is blocked until they are reassigned.'
              : `${label} codes must be unique; linked records need review before deactivation.`}
          </p>
          {errors.status && (
            <p className="av-access-field-error" id={`${id}-status-error`}>
              {errors.status}
            </p>
          )}
        </fieldset>
        <AccessErrors errors={errors} />
        <footer className="av-access-dialog-actions">
          <button type="button" className="av-access-cancel" disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="av-access-primary" disabled={saving}>
            {saving ? (service.mode === 'real' ? 'Saving…' : 'Saving demo…') : `Save ${label}`}
          </button>
        </footer>
      </form>
    </AdminDialog>
  )
}
