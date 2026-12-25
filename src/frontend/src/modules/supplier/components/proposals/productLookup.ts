import type { Portal } from '../../types/portal'

/** A SKU that is no longer active is missing in offerProducts, so earlier proposals are searched too. */
export function findProduct(portal: Portal, productSkuId: string) {
  const active = portal.offerProducts.find((item) => item.productSkuId === productSkuId)
  if (active) return { sku: active.sku, name: active.productName }
  const earlier = portal.data.proposals
    .flatMap((proposal) => proposal.lines ?? [])
    .find((line) => line.productSkuId === productSkuId)
  return earlier && { sku: earlier.sku, name: earlier.product }
}
