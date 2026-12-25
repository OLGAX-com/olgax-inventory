import type {
  CatalogProduct,
  CatalogSnapshot,
  ProductFilters,
  ProductInput,
  VariantInput,
} from '../types/productTypes.ts'
import { productStatuses } from '../types/productTypes.ts'
import { nameLimit, productLimits, skuPattern } from './adminLimits.ts'
import type { FieldErrors } from './fieldErrors.ts'

export const emptyProductFilters: ProductFilters = { categoryId: '', status: '', variants: '' }
export const emptyProductInput: ProductInput = {
  name: '',
  sku: '',
  categoryId: '',
  brandId: '',
  supplierId: '',
  baseUnitId: '',
  packaging: '',
  status: 'Active',
}

export const productPageSize = 5

const normalized = (value: string) => value.trim().toLowerCase()

const variantFilters: Record<ProductFilters['variants'], (count: number) => boolean> = {
  '': () => true,
  with: (count) => count > 0,
  without: (count) => count === 0,
  multiple: (count) => count > 1,
}

export function filterProducts(
  products: CatalogProduct[],
  search: string,
  filters: ProductFilters,
) {
  const term = normalized(search)
  return products.filter(
    (product) =>
      (!filters.categoryId || product.categoryId === filters.categoryId) &&
      (!filters.status || product.status === filters.status) &&
      variantFilters[filters.variants](product.variants.length) &&
      (!term ||
        [
          product.name,
          product.sku,
          ...product.variants.flatMap((variant) => [variant.size, variant.sku, variant.barcode]),
        ].some((value) => normalized(value).includes(term))),
  )
}

export function catalogPage(
  products: CatalogProduct[],
  requested: number,
  selectedId: string | null,
) {
  const pages = Math.max(1, Math.ceil(products.length / productPageSize))
  const page = Math.min(Math.max(1, Math.trunc(requested) || 1), pages)
  const rows = products.slice((page - 1) * productPageSize, page * productPageSize)
  return {
    page,
    pages,
    rows,
    selected: rows.find((product) => product.id === selectedId) ?? rows[0] ?? null,
  }
}

const skuValid = (value: string) => skuPattern.test(value.trim())

export function validateProduct(input: ProductInput, data: CatalogSnapshot, currentId?: string) {
  const errors: FieldErrors = {}
  if (!input.name.trim() || input.name.trim().length > nameLimit)
    errors.name = `Enter a product name of up to ${nameLimit} characters.`
  if (!skuValid(input.sku))
    errors.sku = `Use 1–${productLimits.sku} letters, numbers, dots, hyphens or underscores, starting with a letter or number.`
  else if (
    data.products.some(
      (product) =>
        (product.id !== currentId && normalized(product.sku) === normalized(input.sku)) ||
        product.variants.some((variant) => normalized(variant.sku) === normalized(input.sku)),
    )
  )
    errors.sku = 'This SKU already belongs to a product or variant.'
  if (!data.categories.some((item) => item.id === input.categoryId && item.status === 'Active'))
    errors.categoryId = 'Select an active category.'
  if (
    input.brandId &&
    !data.brands.some((item) => item.id === input.brandId && item.status === 'Active')
  )
    errors.brandId = 'Select an active brand.'
  if (input.supplierId && !data.suppliers.some((item) => item.id === input.supplierId))
    errors.supplierId = 'Select an available supplier.'
  if (!data.units.some((item) => item.id === input.baseUnitId && item.status === 'Active'))
    errors.baseUnitId = 'Select an active base unit.'
  if (input.packaging.trim().length > productLimits.packaging)
    errors.packaging = `Use up to ${productLimits.packaging} characters for packaging.`
  if (!(productStatuses as readonly string[]).includes(input.status))
    errors.status = 'Select Active or Inactive.'
  return errors
}

export function validateVariants(
  variants: VariantInput[],
  productSku: string,
  data: CatalogSnapshot,
  currentId?: string,
) {
  const errors: FieldErrors = {}
  const seenSku = new Set<string>()
  const seenSize = new Set<string>()
  const used = new Set(
    data.products.flatMap((product) => [
      normalized(product.sku),
      ...(product.id === currentId
        ? []
        : product.variants.map((variant) => normalized(variant.sku))),
    ]),
  )
  // The current product's replacement SKU is reserved too.
  used.add(normalized(productSku))
  variants.forEach((variant, index) => {
    const size = normalized(variant.size)
    const sku = normalized(variant.sku)
    if (!size || variant.size.trim().length > productLimits.variantSize)
      errors[`variant-${index}-size`] =
        `Variant ${index + 1}: enter a size/label of up to ${productLimits.variantSize} characters.`
    else if (seenSize.has(size))
      errors[`variant-${index}-size`] = `Variant ${index + 1}: this size/label is repeated.`
    if (!skuValid(variant.sku))
      errors[`variant-${index}-sku`] =
        `Variant ${index + 1}: enter a valid unique SKU (up to ${productLimits.sku} characters).`
    else if (used.has(sku) || seenSku.has(sku))
      errors[`variant-${index}-sku`] =
        `Variant ${index + 1}: this SKU already belongs to a product or variant.`
    if (variant.barcode.trim().length > productLimits.barcode || /[\r\n]/.test(variant.barcode))
      errors[`variant-${index}-barcode`] =
        `Variant ${index + 1}: use a single-line barcode of up to ${productLimits.barcode} characters.`
    seenSize.add(size)
    seenSku.add(sku)
  })
  return errors
}
