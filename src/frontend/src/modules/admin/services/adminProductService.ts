import type { AppMode } from '../../../app/config.ts'
import type { Session } from '../../../services/auth.ts'
import { AuthServiceError } from '../../../services/auth.ts'
import type {
  AdminProductService,
  CatalogProduct,
  CatalogSnapshot,
  ProductInput,
  ProductStatus,
  VariantInput,
} from '../types/productTypes.ts'
import { productData } from '../data/mocks/productData.ts'
import { ProductValidationError, validateProduct, validateVariants } from '../utils/products.ts'
import type {
  CatalogReference,
  MeasurementType,
  ReferenceInput,
  ReferenceKind,
} from '../types/referenceTypes.ts'
import { ReferenceValidationError, referenceInput, validateReference } from '../utils/references.ts'

export function createAdminProductService(
  modeOrSession: AppMode | Session,
  onSessionRejected?: (session: Session) => void,
): AdminProductService {
  const session = typeof modeOrSession === 'string' ? null : modeOrSession
  const mode: AppMode = typeof modeOrSession === 'string' ? modeOrSession : modeOrSession.mode
  const accessToken = session?.mode === 'real' ? session.accessToken : undefined
  const data =
    mode === 'demo'
      ? structuredClone(productData)
      : { products: [], categories: [], brands: [], suppliers: [], units: [] }
  const versions = new Map<string, number>()
  const guard = () => {
    if (mode !== 'demo' && !accessToken)
      throw new Error(
        'Real catalog operations require an authenticated session. No demo fallback in REAL mode.',
      )
  }
  const api = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
    const headers = new Headers(init.headers)
    headers.set('Authorization', `Bearer ${accessToken ?? ''}`)
    if (init.body) headers.set('Content-Type', 'application/json')
    const response = await fetch(path, { ...init, headers, cache: 'no-store' })
    const body = (await response.json().catch(() => null)) as { message?: string } | T | null
    if (response.status === 401 && session) {
      onSessionRejected?.(session)
      throw new AuthServiceError('Your session has expired. Sign in again.', 'authentication')
    }
    if (response.status === 403)
      throw new AuthServiceError('Current Admin access is required.', 'authorization')
    if (response.status === 409)
      throw new Error(
        (body as { message?: string } | null)?.message ||
          'This catalog record changed or conflicts with another record. Reload and retry.',
      )
    if (!response.ok)
      throw new Error(
        (body as { message?: string } | null)?.message ||
          'The catalog request could not be completed.',
      )
    return body as T
  }
  const referencePath = (kind: ReferenceKind) => `/api/admin/references/${kind}`
  const mapCatalog = (snapshot: CatalogSnapshot): CatalogSnapshot => {
    snapshot.products = snapshot.products.map((item) => ({ ...item, supplierId: '' }))
    for (const item of snapshot.products) versions.set(item.id, item.version ?? 1)
    for (const item of [...snapshot.categories, ...snapshot.brands, ...snapshot.units])
      versions.set(item.id, item.version ?? 1)
    return snapshot
  }
  const mapProduct = (item: CatalogProduct): CatalogProduct => {
    const mapped = { ...item, supplierId: '' }
    versions.set(mapped.id, mapped.version ?? 1)
    return mapped
  }
  const mapReference = (item: CatalogReference): CatalogReference => {
    versions.set(item.id, item.version ?? 1)
    return item
  }
  const validatedReference = (kind: ReferenceKind, input: ReferenceInput, currentId?: string) => {
    const errors = validateReference(kind, input, data, currentId)
    if (Object.keys(errors).length) throw new ReferenceValidationError(errors)
    return {
      name: input.name.trim(),
      code: input.code.trim(),
      description: input.description.trim(),
      status: input.status as ProductStatus,
      ...(kind === 'units'
        ? {
            measurementType: input.measurementType as MeasurementType,
            conversion: input.conversion.trim(),
          }
        : {}),
    }
  }
  const updateReference = (kind: ReferenceKind, id: string, input: ReferenceInput) => {
    guard()
    const record = data[kind].find((item) => item.id === id)
    if (!record) throw new Error('The selected demo reference no longer exists.')
    Object.assign(record, validatedReference(kind, input, id))
    return structuredClone(record)
  }
  const validated = (input: ProductInput, variants: VariantInput[], currentId?: string) => {
    const errors = {
      ...validateProduct(input, data, currentId),
      ...validateVariants(variants, input.sku, data, currentId),
    }
    if (Object.keys(errors).length) throw new ProductValidationError(errors)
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
  return {
    mode,
    async getCatalog() {
      guard()
      if (mode === 'real') return mapCatalog(await api<CatalogSnapshot>('/api/admin/products'))
      return structuredClone(data)
    },
    async createProduct(input, variants) {
      guard()
      if (mode === 'real') {
        return mapProduct(
          await api<CatalogProduct>('/api/admin/products', {
            method: 'POST',
            body: JSON.stringify({ ...input, supplierId: undefined, variants }),
          }),
        )
      }
      const product: CatalogProduct = {
        id: `local-product-${crypto.randomUUID()}`,
        ...validated(input, variants),
      }
      data.products.push(product)
      return structuredClone(product)
    },
    async updateProduct(id, input, variants) {
      guard()
      if (mode === 'real') {
        return mapProduct(
          await api<CatalogProduct>(`/api/admin/products/${encodeURIComponent(id)}`, {
            method: 'PUT',
            body: JSON.stringify({
              ...input,
              supplierId: undefined,
              variants,
              version: versions.get(id),
            }),
          }),
        )
      }
      const product = data.products.find((item) => item.id === id)
      if (!product) throw new Error('The selected demo product no longer exists.')
      Object.assign(product, validated(input, variants, id))
      return structuredClone(product)
    },
    async createReference(kind, input) {
      if (mode === 'real') {
        guard()
        return mapReference(
          await api<CatalogReference>(referencePath(kind), {
            method: 'POST',
            body: JSON.stringify(input),
          }),
        )
      }
      guard()
      const record: CatalogReference = {
        id: `local-reference-${crypto.randomUUID()}`,
        ...validatedReference(kind, input),
      }
      data[kind].push(record)
      return structuredClone(record)
    },
    async updateReference(kind, id, input) {
      if (mode === 'real') {
        guard()
        return mapReference(
          await api<CatalogReference>(`${referencePath(kind)}/${encodeURIComponent(id)}`, {
            method: 'PUT',
            body: JSON.stringify({ ...input, version: versions.get(id) }),
          }),
        )
      }
      return updateReference(kind, id, input)
    },
    async setReferenceStatus(kind, id, status) {
      if (mode === 'real') {
        guard()
        await api(`${referencePath(kind)}/${encodeURIComponent(id)}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status, version: versions.get(id) }),
        })
        versions.set(id, (versions.get(id) ?? 0) + 1)
        return { id, status } as CatalogReference
      }
      guard()
      const record = data[kind].find((item) => item.id === id)
      if (!record) throw new Error('The selected demo reference no longer exists.')
      return updateReference(kind, id, { ...referenceInput(record), status })
    },
  }
}
