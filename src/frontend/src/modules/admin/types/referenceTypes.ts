import type { ProductStatus } from './productTypes.ts'

export type ReferenceKind = 'categories' | 'brands' | 'units'
export const measurementTypes = ['Count', 'Weight', 'Volume', 'Packaging'] as const
export type MeasurementType = (typeof measurementTypes)[number]
export type CatalogReference = {
  id: string
  name: string
  code: string
  description: string
  status: ProductStatus
  measurementType?: MeasurementType
  conversion?: string
  version?: number
}
export type ReferenceInput = {
  name: string
  code: string
  description: string
  status: string
  measurementType: string
  conversion: string
}
export const referenceLabels = { categories: 'Category', brands: 'Brand', units: 'Unit' } as const
