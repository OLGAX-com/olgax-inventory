import { offerPrice } from '../../services/proposalRules'
import type { Portal } from '../../types/portal'
import { PageIcon } from '../ui/PageIcon'
import { Panel, Tag } from '../ui/SupplierUI'
import { findProduct } from './productLookup'
import type { ProposalForm } from './useProposalForm'

export function ProposalPreview({ portal, form }: { portal: Portal; form: ProposalForm }) {
  const { profile, contacts } = portal.data
  const { type, offer, lines, buyerId } = form.draft
  return (
    <Panel title="Product Preview" subtitle="How the Purchasing Manager sees your offer">
      {type === 'catalogue' ? (
        <>
          <Tag tone="teal">CANONICAL CATALOGUE LINES</Tag>
          {!lines.length && <p>Add one or more SKUs to preview the proposal.</p>}
          {lines.map((line) => {
            const product = findProduct(portal, line.productSkuId)
            return (
              <div className="srm-proposal-line" key={line.productSkuId}>
                <span>
                  <strong>{product?.name ?? 'Catalogue product'}</strong>
                  <small>
                    {product?.sku} · Order quantity {line.proposedOrderQuantity} · LKR{' '}
                    {line.unitPrice}
                  </small>
                </span>
              </div>
            )
          })}
          <small>
            Available stock and minimum order quantity are separate from proposed order quantity.
          </small>
        </>
      ) : (
        <>
          <div className="srm-product-showcase">
            <PageIcon name="box" size={58} />
          </div>
          <Tag tone="teal">{offer.category || 'Category'}</Tag>
          <h3>{offer.name || 'Product name'}</h3>
          <small>
            {offer.sku} · {offer.unit}
          </small>
          <strong className="srm-product-price">{offerPrice(offer)}</strong>
          <small>Minimum order · {offer.moq || 'Not provided'}</small>
        </>
      )}
      <div className="srm-preview-footer">
        {profile.company || profile.name}
        <br />
        {contacts.find((contact) => contact.id === buyerId)?.name}
      </div>
    </Panel>
  )
}
