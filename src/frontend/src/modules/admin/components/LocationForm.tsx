import { useState, type FormEvent } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { useFormSave } from '../hooks/useFormSave'
import {
  locationStatuses,
  locationTypes,
  type AdminLocation,
  type AdminLocationService,
  type LocationInput,
} from '../types/locationTypes'
import { locationLimits, nameLimit } from '../utils/adminLimits'
import { throwIfInvalid } from '../utils/fieldErrors'
import {
  availableParents,
  emptyLocationInput,
  locationInput,
  validateLocation,
} from '../utils/locations'
import { AccessErrors, AccessField, AdminDialog } from './AccessUI'
import { StatusChoice } from './StatusChoice'

/** Adds a location, edits it, or (parentOnly) changes only its parent. */
export function LocationForm({
  record,
  records,
  service,
  theme,
  parentOnly = false,
  onClose,
  onSaved,
}: {
  record?: AdminLocation
  records: AdminLocation[]
  service: AdminLocationService
  theme: DashboardTheme
  parentOnly?: boolean
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [input, setInput] = useState<LocationInput>(() =>
    record ? locationInput(record) : { ...emptyLocationInput },
  )
  const { errors, saving, save } = useFormSave('The location was not saved.')
  const change = (field: keyof LocationInput) => (value: string) =>
    setInput((previous) => ({ ...previous, [field]: value }))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void save(async () => {
      throwIfInvalid(validateLocation(input, records, record?.id))
      if (record) await service.updateLocation(record.id, input)
      else await service.createLocation(input)
      await onSaved()
      onClose()
    })
  }
  const storage = input.type === 'Storage'
  const alreadyActive = record?.status === 'Active'
  const title = record ? 'Edit Location' : 'Add New Location'

  return (
    <AdminDialog
      title={parentOnly ? 'Assign Parent Location' : title}
      subtitle="Set up a branch, warehouse, or storage sub-location."
      onClose={onClose}
      className="av-location-form"
    >
      <form noValidate onSubmit={submit}>
        <AccessErrors errors={errors} />
        <div className="av-location-fields">
          <AccessField
            label="Location Name"
            value={input.name}
            onChange={change('name')}
            required
            maxLength={nameLimit}
            error={errors.name}
            autoFocus={!parentOnly}
            readOnly={parentOnly}
            placeholder="Enter location name"
          />
          <AccessField
            label="Location Type"
            value={input.type}
            onChange={change('type')}
            required
            error={errors.type}
            readOnly={parentOnly}
          >
            <option value="">Select Branch, Warehouse or Storage</option>
            {locationTypes.map((type) => (
              <option key={type}>{type}</option>
            ))}
          </AccessField>
          <AccessField
            label={storage ? 'Parent Branch' : 'Parent Location (optional)'}
            required={storage}
            value={input.parentId}
            onChange={change('parentId')}
            error={errors.parentId}
            autoFocus={parentOnly}
          >
            <option value="">Choose parent if applicable</option>
            {availableParents(records, input, record?.id).map((parent) => (
              <option key={parent.id} value={parent.id}>
                {parent.name}
              </option>
            ))}
          </AccessField>
          <AccessField
            label="Location Address"
            value={input.address}
            onChange={change('address')}
            maxLength={locationLimits.address}
            error={errors.address}
            readOnly={parentOnly}
            placeholder="Enter location address"
          />
        </div>
        <StatusChoice
          className="av-location-status"
          options={locationStatuses}
          value={input.status}
          onChange={change('status')}
          lockedOption={alreadyActive ? 'Planned' : undefined}
          disabled={parentOnly}
          icons={{ selected: 'locationRadioSelected', empty: 'locationRadioEmpty' }}
          theme={theme}
          help={
            alreadyActive
              ? 'Deactivation requires review; Edit cannot make an active location inactive.'
              : 'Planned locations are excluded from the active count.'
          }
          error={errors.status}
        />
        {service.mode === 'demo' && (
          <p className="av-dashboard-sr-only">
            Fictional demo only. Saved in memory, not to a backend.
          </p>
        )}
        <div className="av-access-dialog-actions">
          <button type="button" className="av-access-cancel" disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="av-access-primary" disabled={saving}>
            {saving ? 'Saving…' : record ? 'Save Changes' : 'Add Location'}
          </button>
        </div>
      </form>
    </AdminDialog>
  )
}
