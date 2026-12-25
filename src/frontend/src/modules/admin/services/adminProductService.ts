import type { AppMode } from '../../../app/config.ts'
import type { Session } from '../../../services/auth.ts'
import type {
  AdminProductService,
  CatalogProduct,
  CatalogSnapshot,
  ProductInput,
  VariantInput,
} from '../types/productTypes.ts'
import type { CatalogReference, ReferenceKind } from '../types/referenceTypes.ts'
import { createAdminApi } from './adminApi.ts'
import { createDemoProductService } from './demo/demoProductService.ts'

const productsPath = '/api/admin/products'
const referencePath = (kind: ReferenceKind, id?: string) =>
  `/api/admin/references/${kind}${id ? `/${encodeURIComponent(id)}` : ''}`

/** The product API has no supplier field, so the form value is not sent. */
const productBody = (input: ProductInput, variants: VariantInput[]) => ({
  ...input,
  supplierId: undefined,
  variants,
})

export function createAdminProductService(
  sessionOrMode: AppMode | Session,
  onSessionRejected?: (session: Session) => void,
): AdminProductService {
  const session = typeof sessionOrMode === 'string' ? null : sessionOrMode
  if ((session?.mode ?? sessionOrMode) === 'demo') return createDemoProductService()

  const api = createAdminApi(session, {
    name: 'Product Catalog',
    failure: 'The catalog request could not be completed. Try again.',
    onSessionRejected,
  })
  // The last version of each record. The API refuses a save when somebody else changed the record.
  const versions = new Map<string, number>()
  const remember = <T extends { id: string; version?: number }>(record: T) => {
    versions.set(record.id, record.version ?? 1)
    return record
  }
  const toProduct = (product: CatalogProduct): CatalogProduct =>
    remember({ ...product, supplierId: '' })

  return {
    mode: 'real',
    async getCatalog() {
      const catalog = await api<CatalogSnapshot>(productsPath)
      for (const reference of [...catalog.categories, ...catalog.brands, ...catalog.units])
        remember(reference)
      return { ...catalog, products: catalog.products.map(toProduct) }
    },
    async createProduct(input, variants) {
      const body = productBody(input, variants)
      return toProduct(await api<CatalogProduct>(productsPath, { method: 'POST', body }))
    },
    async updateProduct(id, input, variants) {
      const body = { ...productBody(input, variants), version: versions.get(id) }
      const path = `${productsPath}/${encodeURIComponent(id)}`
      return toProduct(await api<CatalogProduct>(path, { method: 'PUT', body }))
    },
    async createReference(kind, input) {
      return remember(
        await api<CatalogReference>(referencePath(kind), { method: 'POST', body: input }),
      )
    },
    async updateReference(kind, id, input) {
      const body = { ...input, version: versions.get(id) }
      return remember(await api<CatalogReference>(referencePath(kind, id), { method: 'PUT', body }))
    },
    async setReferenceStatus(kind, id, status) {
      const body = { status, version: versions.get(id) }
      await api(`${referencePath(kind, id)}/status`, { method: 'PATCH', body })
      // This call returns no record, but the server also raises the version by one.
      versions.set(id, (versions.get(id) ?? 0) + 1)
      return { id, status } as CatalogReference
    },
  }
}
