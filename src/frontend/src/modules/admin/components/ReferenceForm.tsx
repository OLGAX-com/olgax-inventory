import { useState, type FormEvent } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { useFormSave } from '../hooks/useFormSave'
import type { AdminProductService, CatalogSnapshot } from '../types/productTypes'
import {
  measurementTypes,
  referenceLabels,
  type CatalogReference,
  type ReferenceInput,
  type ReferenceKind,
} from '../types/referenceTypes'
import { nameLimit, referenceLimits } from '../utils/adminLimits'
import { throwIfInvalid } from '../utils/fieldErrors'
import {
  emptyReferenceInput,
  linkedProducts,
  referenceInput,
  validateReference,
} from '../utils/references'
import { AccessErrors, AccessField, AdminDialog } from './AccessUI'
import { StatusChoice } from './StatusChoice'

const addSubtitles: Record<ReferenceKind, string> = {
  categories: 'Create a standardized product category.',
  brands: 'Create a brand independent of its supplier.',
  units: 'Define a unit of measure for product records.',
}

/** Adds or edits a category, a brand or a unit. */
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
  const { errors, setErrors, saving, save } = useFormSave('Could not save this reference.')
  const label = referenceLabels[kind]
  const labelInText = label.toLowerCase()
  const unit = kind === 'units'
  const inUse = record !== undefined && linkedProducts(data, kind, record.id).length > 0
  const editSubtitle =
    service.mode === 'real'
      ? `Edit this ${labelInText} reference.`
      : 'Edit this fictional catalog reference. Changes stay in memory.'

  const change = (key: keyof ReferenceInput) => (value: string) => {
    setInput((previous) => ({ ...previous, [key]: value }))
    setErrors({})
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    void save(async () => {
      throwIfInvalid(validateReference(kind, input, data, record?.id))
      if (record) await service.updateReference(kind, record.id, input)
      else await service.createReference(kind, input)
      await onSaved()
      onClose()
    })
  }

  return (
    <AdminDialog
      title={`${record ? 'Edit' : 'Add'} ${label}`}
      subtitle={record ? editSubtitle : addSubtitles[kind]}
      onClose={onClose}
      className={`av-reference-form av-reference-form--${kind}`}
    >
      <form noValidate onSubmit={submit}>
        <div className="av-reference-fields">
          <AccessField
            label={`${label} Name`}
            required
            value={input.name}
            maxLength={nameLimit}
            autoFocus
            placeholder={unit ? 'e.g. Gram' : `Enter ${labelInText} name`}
            error={errors.name}
            onChange={change('name')}
          />
          <AccessField
            label={`${label} Code`}
            required
            value={input.code}
            maxLength={referenceLimits.code}
            placeholder={unit ? 'e.g. g' : `Unique ${labelInText} code`}
            error={errors.code}
            onChange={change('code')}
          />
          {unit ? (
            <>
              <AccessField
                label="Measurement Type"
                required
                value={input.measurementType}
                error={errors.measurementType}
                onChange={change('measurementType')}
              >
                <option value="">{measurementTypes.join(', ')}</option>
                {measurementTypes.map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </AccessField>
              <AccessField
                label="Conversion (optional)"
                value={input.conversion}
                maxLength={referenceLimits.conversion}
                placeholder="Standard or product-specific conversion"
                error={errors.conversion}
                onChange={change('conversion')}
              />
            </>
          ) : (
            <AccessField
              label="Description (optional)"
              value={input.description}
              maxLength={referenceLimits.description}
              placeholder={`Describe this ${labelInText}`}
              error={errors.description}
              onChange={change('description')}
            />
          )}
        </div>
        <StatusChoice
          className="av-reference-status"
          options={['Inactive', 'Active']}
          value={input.status}
          onChange={change('status')}
          icons={{ selected: 'referenceRadioSelected', empty: 'referenceRadioEmpty' }}
          theme={theme}
          help={
            inUse
              ? 'Linked to products; deactivation is blocked until they are reassigned.'
              : `${label} codes must be unique; linked records need review before deactivation.`
          }
          error={errors.status}
        />
        <AccessErrors errors={errors} />
        <footer className="av-access-dialog-actions">
          <button type="button" className="av-access-cancel" disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="av-access-primary" disabled={saving}>
            {saving ? 'Saving…' : `Save ${label}`}
          </button>
        </footer>
      </form>
    </AdminDialog>
  )
}
