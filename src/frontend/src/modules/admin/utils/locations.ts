import { locationStatuses, locationTypes } from '../types/locationTypes.ts'
import type { AdminLocation, LocationInput, LocationType } from '../types/locationTypes.ts'
import { locationCodePattern, locationLimits, nameLimit } from './adminLimits.ts'
import type { FieldErrors } from './fieldErrors.ts'

export const emptyLocationInput: LocationInput = {
  name: '',
  code: '',
  type: '',
  parentId: '',
  address: '',
  status: 'Planned',
}

const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase()

export const locationInput = (record: AdminLocation): LocationInput => ({
  name: record.name,
  code: record.code,
  type: record.type,
  parentId: record.parentId,
  address: record.address,
  status: record.status,
})

export const isActive = (record: AdminLocation) => record.status === 'Active'

export function locationCounts(records: AdminLocation[]) {
  const active = records.filter(isActive)
  return {
    branches: active.filter((item) => item.type === 'Branch').length,
    warehouses: active.filter((item) => item.type === 'Warehouse' && !item.parentId).length,
    activeLocations: active.filter((item) => item.type !== 'Storage').length,
  }
}

/** The short word below the name in the company structure. */
export function locationPurpose(record: AdminLocation) {
  if (record.description === 'Company operations') return 'HQ'
  return { Branch: 'Retail', Warehouse: 'Distribution', Storage: 'Sub-location' }[record.type]
}

export function locationDescription(record: AdminLocation, records: AdminLocation[]) {
  if (record.status === 'Planned') return 'Planned facility · Not active'
  if (record.type === 'Storage') {
    const parent = records.find((item) => item.id === record.parentId)
    return `Sub-location of ${parent?.name ?? 'unassigned branch'}`
  }
  if (record.type === 'Warehouse') return record.description || `${record.code} · Warehouse`
  const hasStorage = records.some((item) => item.type === 'Storage' && item.parentId === record.id)
  return `${record.code} · ${record.description || 'Branch'}${hasStorage ? ' · Storage' : ''}`
}

export function locationBadge(record: AdminLocation) {
  if (record.status === 'Planned') return { label: 'Planned', style: 'planned' }
  if (record.type === 'Storage') return { label: 'Sub-location', style: 'storage' }
  return { label: 'Active', style: 'active' }
}

/** Explains why storage is not in the number of active locations. */
export function storageNote(records: AdminLocation[]) {
  const storage = records.filter((item) => item.type === 'Storage' && isActive(item))
  const parent = records.find((item) => item.id === storage[0]?.parentId)
  return storage.length === 1 && parent
    ? `${storage[0].name} is a sub-location of ${parent.name}.`
    : 'Storage sub-locations are excluded from independent facility counts.'
}

export function isDescendant(records: AdminLocation[], candidateId: string, ancestorId: string) {
  const visited = new Set<string>()
  let id = candidateId
  while (id) {
    if (id === ancestorId) return true
    if (visited.has(id)) return true
    visited.add(id)
    id = records.find((item) => item.id === id)?.parentId ?? ''
  }
  return false
}

export function availableParents(
  records: AdminLocation[],
  input: LocationInput,
  currentId?: string,
) {
  return records.filter(
    (record) =>
      record.type !== 'Storage' &&
      (input.type !== 'Storage' || record.type === 'Branch') &&
      (input.status !== 'Active' || record.status === 'Active') &&
      (!currentId || !isDescendant(records, record.id, currentId)),
  )
}

export function nextLocationCode(type: LocationType, records: AdminLocation[]) {
  const prefix = { Branch: 'BR', Warehouse: 'WH', Storage: 'ST' }[type]
  const usedCodes = records.map((record) => normalize(record.code))
  const codeOf = (number: number) => `${prefix}-${String(number).padStart(3, '0')}`
  let number = 1
  while (usedCodes.includes(normalize(codeOf(number)))) number++
  return codeOf(number)
}

export function validateLocation(
  input: LocationInput,
  records: AdminLocation[],
  currentId?: string,
) {
  const errors: FieldErrors = {}
  const current = records.find((record) => record.id === currentId)
  if (!input.name.trim() || input.name.trim().length > nameLimit)
    errors.name = `Enter a location name of up to ${nameLimit} characters.`
  else if (
    records.some(
      (record) => record.id !== currentId && normalize(record.name) === normalize(input.name),
    )
  )
    errors.name = 'This location name already exists.'
  if (input.code && !locationCodePattern.test(input.code.trim()))
    errors.code = 'Use up to 24 letters, numbers or hyphens for the code.'
  else if (
    input.code &&
    records.some(
      (record) => record.id !== currentId && normalize(record.code) === normalize(input.code),
    )
  )
    errors.code = 'This location code already exists.'
  if (!(locationTypes as readonly string[]).includes(input.type))
    errors.type = 'Select Branch, Warehouse or Storage.'
  if (!(locationStatuses as readonly string[]).includes(input.status))
    errors.status = 'Select Planned or Active.'
  if (input.address.trim().length > locationLimits.address)
    errors.address = `Use up to ${locationLimits.address} characters for the address.`
  if (input.type === 'Storage' && !input.parentId)
    errors.parentId = 'Select a parent branch for this storage sub-location.'
  if (
    input.parentId &&
    !availableParents(records, input, currentId).some((record) => record.id === input.parentId)
  )
    errors.parentId =
      'Choose an eligible parent. Self-links, circular links, storage parents and active children of planned parents are not supported.'
  if (current?.status === 'Active' && input.status !== 'Active')
    errors.status =
      'An active location cannot be deactivated through Edit. Use the review-only deactivation action.'
  const children = records.filter((record) => record.parentId === currentId)
  if (
    currentId &&
    children.length &&
    (input.type === 'Storage' ||
      (input.type !== 'Branch' && children.some((record) => record.type === 'Storage')))
  )
    errors.type = 'Reassign child locations before changing this parent type.'
  return errors
}
