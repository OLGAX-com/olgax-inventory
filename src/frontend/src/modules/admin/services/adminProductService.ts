import type { AppMode } from '../../../app/config.ts'
import type { AdminProductService, CatalogProduct, ProductInput, ProductStatus, VariantInput } from '../productTypes.ts'
import { productData } from '../mocks/productData.ts'
import { ProductValidationError, validateProduct, validateVariants } from '../utils/products.ts'
import type { CatalogReference, MeasurementType, ReferenceInput, ReferenceKind } from '../referenceTypes.ts'
import { ReferenceValidationError, referenceInput, validateReference } from '../utils/references.ts'

export function createAdminProductService(mode: AppMode): AdminProductService {
  const data = structuredClone(productData)
  const guard = () => { if (mode !== 'demo') throw new Error('Product Catalog backend integration is unavailable. No demo fallback in REAL mode.') }
  const validatedReference = (kind: ReferenceKind, input: ReferenceInput, currentId?: string) => {
    const errors = validateReference(kind, input, data, currentId)
    if (Object.keys(errors).length) throw new ReferenceValidationError(errors)
    return { name: input.name.trim(), code: input.code.trim(), description: input.description.trim(), status: input.status as ProductStatus,
      ...(kind === 'units' ? { measurementType: input.measurementType as MeasurementType, conversion: input.conversion.trim() } : {}) }
  }
  const updateReference = (kind: ReferenceKind, id: string, input: ReferenceInput) => {
    guard()
    const record = data[kind].find(item => item.id === id)
    if (!record) throw new Error('The selected demo reference no longer exists.')
    Object.assign(record, validatedReference(kind, input, id))
    return structuredClone(record)
  }
  const validated = (input: ProductInput, variants: VariantInput[], currentId?: string) => {
    const errors = { ...validateProduct(input, data, currentId), ...validateVariants(variants, input.sku, data, currentId) }
    if (Object.keys(errors).length) throw new ProductValidationError(errors)
    return { name: input.name.trim(), sku: input.sku.trim(), categoryId: input.categoryId, brandId: input.brandId, supplierId: input.supplierId,
      baseUnitId: input.baseUnitId, packaging: input.packaging.trim(), status: input.status as ProductStatus,
      variants: variants.map(variant => ({ size: variant.size.trim(), sku: variant.sku.trim(), barcode: variant.barcode.trim() })) }
  }
  return {
    async getCatalog() { guard(); return structuredClone(data) },
    async createProduct(input, variants) {
      guard()
      const product: CatalogProduct = { id: `local-product-${crypto.randomUUID()}`, ...validated(input, variants) }
      data.products.push(product)
      return structuredClone(product)
    },
    async updateProduct(id, input, variants) {
      guard()
      const product = data.products.find(item => item.id === id)
      if (!product) throw new Error('The selected demo product no longer exists.')
      Object.assign(product, validated(input, variants, id))
      return structuredClone(product)
    },
    async createReference(kind, input) {
      guard()
      const record: CatalogReference = { id: `local-reference-${crypto.randomUUID()}`, ...validatedReference(kind, input) }
      data[kind].push(record)
      return structuredClone(record)
    },
    async updateReference(kind, id, input) { return updateReference(kind, id, input) },
    async setReferenceStatus(kind, id, status) {
      guard()
      const record = data[kind].find(item => item.id === id)
      if (!record) throw new Error('The selected demo reference no longer exists.')
      return updateReference(kind, id, { ...referenceInput(record), status })
    },
  }
}
