import type { Offer } from '../../types/portal'
import { pricingFields, productFields } from './offerFields'

const facts = [
  ...productFields,
  ...pricingFields,
  ['description', 'Description'] as const,
  ['message', 'Message'] as const,
]

export function OfferDetails({ offer }: { offer: Offer }) {
  return (
    <dl className="sup-facts">
      {facts.map(([key, label]) => (
        <div key={key}>
          <dt>{label.replace(' *', '')}</dt>
          <dd>{offer[key] || 'Not provided'}</dd>
        </div>
      ))}
    </dl>
  )
}
