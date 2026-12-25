import type { CatalogSnapshot } from '../types/productTypes.ts'
import type { CatalogReference, ReferenceInput, ReferenceKind } from '../types/referenceTypes.ts'
import { measurementTypes } from '../types/referenceTypes.ts'

const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase()
export const emptyReferenceInput: ReferenceInput = {
  name: '',
  code: '',
  description: '',
  status: 'Active',
  measurementType: '',
  conversion: '',
}
export const referenceInput = (record: CatalogReference): ReferenceInput => ({
  name: record.name,
  code: record.code,
  description: record.description,
  status: record.status,
  measurementType: record.measurementType ?? '',
  conversion: record.conversion ?? '',
})
export function searchReferences(records: CatalogReference[], search: string) {
  const term = normalize(search)
  return records.filter((record) =>
    [
      record.name,
      record.code,
      record.description,
      record.status,
      record.measurementType ?? '',
      record.conversion ?? '',
    ].some((value) => normalize(value).includes(term)),
  )
}
export function linkedProducts(data: CatalogSnapshot, kind: ReferenceKind, id: string) {
  return data.products.filter(
    (product) =>
      (kind === 'categories'
        ? product.categoryId
        : kind === 'brands'
          ? product.brandId
          : product.baseUnitId) === id,
  )
}
export class ReferenceValidationError extends Error {
  fields: Record<string, string>
  constructor(fields: Record<string, string>) {
    super('Check the highlighted reference fields.')
    this.fields = fields
  }
}
export function validateReference(
  kind: ReferenceKind,
  input: ReferenceInput,
  data: CatalogSnapshot,
  currentId?: string,
) {
  const errors: Record<string, string> = {}
  if (!input.name.trim() || input.name.trim().length > 120)
    errors.name = 'Enter a name of up to 120 characters.'
  else if (
    data[kind].some(
      (record) => record.id !== currentId && normalize(record.name) === normalize(input.name),
    )
  )
    errors.name = 'This name already exists in this demo reference list.'
  if (!/^[a-z0-9][a-z0-9._-]{0,31}$/i.test(input.code.trim()))
    errors.code =
      'Use 1–32 letters, numbers, dots, hyphens or underscores, starting with a letter or number.'
  else if (
    data[kind].some(
      (record) => record.id !== currentId && normalize(record.code) === normalize(input.code),
    )
  )
    errors.code = 'This code already exists in this demo reference list.'
  if (input.description.trim().length > 300) errors.description = 'Use up to 300 characters.'
  if (!['Active', 'Inactive'].includes(input.status)) errors.status = 'Choose Active or Inactive.'
  if (currentId && input.status === 'Inactive' && linkedProducts(data, kind, currentId).length)
    errors.status =
      'Cannot deactivate a reference linked to products. Reassign those products first.'
  if (kind === 'units') {
    if (!(measurementTypes as readonly string[]).includes(input.measurementType))
      errors.measurementType = 'Select Count, Weight, Volume or Packaging.'
    const current = data.units.find((record) => record.id === currentId)
    if (
      current &&
      current.measurementType !== input.measurementType &&
      linkedProducts(data, kind, current.id).length
    )
      errors.measurementType = 'Cannot change the measurement type of a unit used by products.'
    if (input.conversion.trim().length > 160 || /[\r\n]/.test(input.conversion))
      errors.conversion = 'Use a single-line conversion note of up to 160 characters.'
  }
  return errors
}
