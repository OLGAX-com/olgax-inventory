import type { CatalogSnapshot } from '../types/productTypes.ts'
import type { CatalogReference, ReferenceInput, ReferenceKind } from '../types/referenceTypes.ts'
import { measurementTypes } from '../types/referenceTypes.ts'
import { nameLimit, referenceCodePattern, referenceLimits } from './adminLimits.ts'
import type { FieldErrors } from './fieldErrors.ts'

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

const productField = { categories: 'categoryId', brands: 'brandId', units: 'baseUnitId' } as const

export function linkedProducts(data: CatalogSnapshot, kind: ReferenceKind, id: string) {
  return data.products.filter((product) => product[productField[kind]] === id)
}

export function validateReference(
  kind: ReferenceKind,
  input: ReferenceInput,
  data: CatalogSnapshot,
  currentId?: string,
) {
  const errors: FieldErrors = {}
  if (!input.name.trim() || input.name.trim().length > nameLimit)
    errors.name = `Enter a name of up to ${nameLimit} characters.`
  else if (
    data[kind].some(
      (record) => record.id !== currentId && normalize(record.name) === normalize(input.name),
    )
  )
    errors.name = 'This name already exists in this list.'
  if (!referenceCodePattern.test(input.code.trim()))
    errors.code = `Use 1–${referenceLimits.code} letters, numbers, dots, hyphens or underscores, starting with a letter or number.`
  else if (
    data[kind].some(
      (record) => record.id !== currentId && normalize(record.code) === normalize(input.code),
    )
  )
    errors.code = 'This code already exists in this list.'
  if (input.description.trim().length > referenceLimits.description)
    errors.description = `Use up to ${referenceLimits.description} characters.`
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
    if (
      input.conversion.trim().length > referenceLimits.conversion ||
      /[\r\n]/.test(input.conversion)
    )
      errors.conversion = `Use a single-line conversion note of up to ${referenceLimits.conversion} characters.`
  }
  return errors
}
