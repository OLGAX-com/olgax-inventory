import { productData } from '../../data/mocks/productData.ts'
import type {
  AdminProductService,
  CatalogProduct,
  CatalogSnapshot,
  ProductInput,
  ProductStatus,
  VariantInput,
} from '../../types/productTypes.ts'
import type {
  CatalogReference,
  MeasurementType,
  ReferenceInput,
  ReferenceKind,
} from '../../types/referenceTypes.ts'
import { throwIfInvalid } from '../../utils/fieldErrors.ts'
import { validateProduct, validateVariants } from '../../utils/products.ts'
import { referenceInput, validateReference } from '../../utils/references.ts'

/** Sample products and references in memory. Changes are lost when the page is loaded again. */
export function createDemoProductService(): AdminProductService {
  const data: CatalogSnapshot = structuredClone(productData)

  const checkedProduct = (input: ProductInput, variants: VariantInput[], currentId?: string) => {
    throwIfInvalid({
      ...validateProduct(input, data, currentId),
      ...validateVariants(variants, input.sku, data, currentId),
    })
    return {
      name: input.name.trim(),
      sku: input.sku.trim(),
      categoryId: input.categoryId,
      brandId: input.brandId,
      supplierId: input.supplierId,
      baseUnitId: input.baseUnitId,
      packaging: input.packaging.trim(),
      status: input.status as ProductStatus,
      variants: variants.map((variant) => ({
        size: variant.size.trim(),
        sku: variant.sku.trim(),
        barcode: variant.barcode.trim(),
      })),
    }
  }
  const checkedReference = (kind: ReferenceKind, input: ReferenceInput, currentId?: string) => {
    throwIfInvalid(validateReference(kind, input, data, currentId))
    return {
      name: input.name.trim(),
      code: input.code.trim(),
      description: input.description.trim(),
      status: input.status as ProductStatus,
      ...(kind === 'units' && {
        measurementType: input.measurementType as MeasurementType,
        conversion: input.conversion.trim(),
      }),
    }
  }
  const findReference = (kind: ReferenceKind, id: string) => {
    const record = data[kind].find((item) => item.id === id)
    if (!record) throw new Error('The selected demo reference no longer exists.')
    return record
  }
  const updateReference = async (kind: ReferenceKind, id: string, input: ReferenceInput) => {
    const record = findReference(kind, id)
    Object.assign(record, checkedReference(kind, input, id))
    return structuredClone(record)
  }

  return {
    mode: 'demo',
    async getCatalog() {
      return structuredClone(data)
    },
    async createProduct(input, variants) {
      const product: CatalogProduct = {
        id: `local-product-${crypto.randomUUID()}`,
        ...checkedProduct(input, variants),
      }
      data.products.push(product)
      return structuredClone(product)
    },
    async updateProduct(id, input, variants) {
      const product = data.products.find((item) => item.id === id)
      if (!product) throw new Error('The selected demo product no longer exists.')
      Object.assign(product, checkedProduct(input, variants, id))
      return structuredClone(product)
    },
    async createReference(kind, input) {
      const record: CatalogReference = {
        id: `local-reference-${crypto.randomUUID()}`,
        ...checkedReference(kind, input),
      }
      data[kind].push(record)
      return structuredClone(record)
    },
    updateReference,
    async setReferenceStatus(kind, id, status) {
      return updateReference(kind, id, { ...referenceInput(findReference(kind, id)), status })
    },
  }
}
