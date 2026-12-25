import { offerFieldLengths } from '../../services/supplierLimits'
import type { Offer } from '../../types/portal'
import { Note, TextField } from '../ui/SupplierUI'
import { pricingFields, productFields, type OfferField } from './offerFields'

type Props = {
  offer: Offer
  onChange: (key: keyof Offer, value: string) => void
}

function FieldGrid({ fields, offer, onChange }: Props & { fields: OfferField[] }) {
  return (
    <div className="srm-field-grid">
      {fields.map(([key, label, type]) => (
        <TextField
          key={key}
          label={label}
          type={type}
          value={offer[key]}
          onChange={(value) => onChange(key, value)}
          min={type === 'number' ? '0' : undefined}
          step={key === 'price' ? '0.01' : undefined}
          maxLength={type === 'text' ? offerFieldLengths[key] : undefined}
        />
      ))}
    </div>
  )
}

export function NewProductFields({ offer, onChange }: Props) {
  return (
    <>
      <FieldGrid fields={productFields} offer={offer} onChange={onChange} />
      <label className="srm-field srm-field-wide">
        <span>PRODUCT DESCRIPTION *</span>
        <textarea
          rows={3}
          value={offer.description}
          required
          maxLength={offerFieldLengths.description}
          onChange={(event) => onChange('description', event.target.value)}
        />
      </label>
      <div className="srm-form-divider">PRICING &amp; AVAILABILITY</div>
      <FieldGrid fields={pricingFields} offer={offer} onChange={onChange} />
    </>
  )
}

export function DeliveryAndMessage({
  destination,
  message,
  onMessageChange,
}: {
  destination: string
  message: string
  onMessageChange: (value: string) => void
}) {
  return (
    <>
      <div className="srm-form-divider">DELIVERY &amp; ADDITIONAL INFORMATION</div>
      <Note>
        <strong>DELIVERY DESTINATION</strong>
        <div>{destination}</div>
      </Note>
      <label className="srm-field srm-field-wide">
        <span>MESSAGE TO PURCHASING MANAGER</span>
        <textarea
          value={message}
          rows={2}
          maxLength={offerFieldLengths.message}
          onChange={(event) => onMessageChange(event.target.value)}
        />
      </label>
    </>
  )
}
