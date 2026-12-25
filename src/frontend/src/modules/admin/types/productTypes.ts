// Frontend catalog presentation contracts; not stock, pricing or backend DTOs.
import type { CatalogReference, ReferenceInput, ReferenceKind } from './referenceTypes.ts'

export const productStatuses = ['Active', 'Inactive'] as const
export type ProductStatus = (typeof productStatuses)[number]
export type ProductInput = {
  name: string
  sku: string
  categoryId: string
  brandId: string
  supplierId: string
  baseUnitId: string
  packaging: string
  status: string
}
export type VariantInput = { size: string; sku: string; barcode: string }
export type CatalogProduct = Omit<ProductInput, 'status'> & {
  id: string
  status: ProductStatus
  variants: VariantInput[]
  version?: number
}
export type CatalogOption = { id: string; name: string }
export type CatalogSnapshot = {
  products: CatalogProduct[]
  categories: CatalogReference[]
  brands: CatalogReference[]
  suppliers: CatalogOption[]
  units: CatalogReference[]
}
export type ProductFilters = {
  categoryId: string
  status: string
  variants: '' | 'with' | 'without' | 'multiple'
}

export interface AdminProductService {
  readonly mode?: 'demo' | 'real'
  getCatalog(): Promise<CatalogSnapshot>
  createProduct(input: ProductInput, variants: VariantInput[]): Promise<CatalogProduct>
  updateProduct(id: string, input: ProductInput, variants: VariantInput[]): Promise<CatalogProduct>
  createReference(kind: ReferenceKind, input: ReferenceInput): Promise<CatalogReference>
  updateReference(kind: ReferenceKind, id: string, input: ReferenceInput): Promise<CatalogReference>
  setReferenceStatus(
    kind: ReferenceKind,
    id: string,
    status: ProductStatus,
  ): Promise<CatalogReference>
}
