import { locationStatuses, locationTypes } from '../types/locationTypes.ts'
import type { AdminLocation, LocationInput, LocationType } from '../types/locationTypes.ts'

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
export function locationCounts(records: AdminLocation[]) {
  const branches = records.filter(
    (item) => item.status === 'Active' && item.type === 'Branch',
  ).length
  const warehouses = records.filter(
    (item) => item.status === 'Active' && item.type === 'Warehouse' && !item.parentId,
  ).length
  return {
    branches,
    warehouses,
    activeLocations: records.filter((item) => item.status === 'Active' && item.type !== 'Storage')
      .length,
  }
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
  let number = 1
  while (
    records.some(
      (record) =>
        normalize(record.code) === normalize(`${prefix}-${String(number).padStart(3, '0')}`),
    )
  )
    number++
  return `${prefix}-${String(number).padStart(3, '0')}`
}
export function validateLocation(
  input: LocationInput,
  records: AdminLocation[],
  currentId?: string,
) {
  const errors: Record<string, string> = {},
    current = records.find((record) => record.id === currentId)
  if (!input.name.trim() || input.name.trim().length > 120)
    errors.name = 'Enter a location name of up to 120 characters.'
  else if (
    records.some(
      (record) => record.id !== currentId && normalize(record.name) === normalize(input.name),
    )
  )
    errors.name = 'This location name already exists in the demo.'
  if (input.code && !/^[A-Za-z0-9-]{1,24}$/.test(input.code.trim()))
    errors.code = 'Use up to 24 letters, numbers or hyphens for the code.'
  else if (
    input.code &&
    records.some(
      (record) => record.id !== currentId && normalize(record.code) === normalize(input.code),
    )
  )
    errors.code = 'This location code already exists in the demo.'
  if (!(locationTypes as readonly string[]).includes(input.type))
    errors.type = 'Select Branch, Warehouse or Storage.'
  if (!(locationStatuses as readonly string[]).includes(input.status))
    errors.status = 'Select Planned or Active.'
  if (input.address.trim().length > 300)
    errors.address = 'Use up to 300 characters for the address.'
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
export class LocationValidationError extends Error {
  fields: Record<string, string>
  constructor(fields: Record<string, string>) {
    super('Check the highlighted location fields.')
    this.fields = fields
  }
}
