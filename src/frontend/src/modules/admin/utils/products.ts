import type {
  CatalogProduct,
  CatalogSnapshot,
  ProductFilters,
  ProductInput,
  VariantInput,
} from '../types/productTypes.ts'
import { productStatuses } from '../types/productTypes.ts'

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
const normalized = (value: string) => value.trim().toLowerCase()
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
      (!filters.variants ||
        (filters.variants === 'with'
          ? product.variants.length > 0
          : filters.variants === 'without'
            ? product.variants.length === 0
            : product.variants.length > 1)) &&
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
  const pages = Math.max(1, Math.ceil(products.length / 5))
  const page = Math.min(Math.max(1, Math.trunc(requested) || 1), pages)
  const rows = products.slice((page - 1) * 5, page * 5)
  return {
    page,
    pages,
    rows,
    selected: rows.find((product) => product.id === selectedId) ?? rows[0] ?? null,
  }
}
export class ProductValidationError extends Error {
  fields: Record<string, string>
  constructor(fields: Record<string, string>) {
    super('Check the highlighted demo product fields.')
    this.fields = fields
  }
}
const skuValid = (value: string) => /^[a-z0-9][a-z0-9._-]{0,63}$/i.test(value.trim())
export function validateProduct(input: ProductInput, data: CatalogSnapshot, currentId?: string) {
  const errors: Record<string, string> = {}
  if (!input.name.trim() || input.name.trim().length > 120)
    errors.name = 'Enter a product name of up to 120 characters.'
  if (!skuValid(input.sku))
    errors.sku =
      'Use 1–64 letters, numbers, dots, hyphens or underscores, starting with a letter or number.'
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
    errors.brandId = 'Select an active demo brand.'
  if (input.supplierId && !data.suppliers.some((item) => item.id === input.supplierId))
    errors.supplierId = 'Select an available demo supplier.'
  if (!data.units.some((item) => item.id === input.baseUnitId && item.status === 'Active'))
    errors.baseUnitId = 'Select an active base unit.'
  if (input.packaging.trim().length > 80)
    errors.packaging = 'Use up to 80 characters for packaging.'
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
  const errors: Record<string, string> = {},
    seenSku = new Set<string>(),
    seenSize = new Set<string>()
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
    const size = normalized(variant.size),
      sku = normalized(variant.sku)
    if (!size || variant.size.trim().length > 80)
      errors[`variant-${index}-size`] =
        `Variant ${index + 1}: enter a size/label of up to 80 characters.`
    else if (seenSize.has(size))
      errors[`variant-${index}-size`] = `Variant ${index + 1}: this size/label is repeated.`
    if (!skuValid(variant.sku))
      errors[`variant-${index}-sku`] =
        `Variant ${index + 1}: enter a valid unique SKU (up to 64 characters).`
    else if (used.has(sku) || seenSku.has(sku))
      errors[`variant-${index}-sku`] =
        `Variant ${index + 1}: this SKU already belongs to a product or variant.`
    if (variant.barcode.trim().length > 64 || /[\r\n]/.test(variant.barcode))
      errors[`variant-${index}-barcode`] =
        `Variant ${index + 1}: use a single-line barcode of up to 64 characters.`
    seenSize.add(size)
    seenSku.add(sku)
  })
  return errors
}
