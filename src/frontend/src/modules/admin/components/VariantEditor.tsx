import type { VariantInput } from '../types/productTypes'
import { productLimits } from '../utils/adminLimits'
import type { FieldErrors } from '../utils/fieldErrors'
import { AccessField } from './AccessUI'

/** The list of variants. One variant at a time is open for editing. */
export function VariantEditor({
  productName,
  variants,
  editing,
  errors,
  onEdit,
  onChange,
  onDone,
  onRemove,
  onAdd,
}: {
  productName: string
  variants: VariantInput[]
  editing: number | null
  errors: FieldErrors
  onEdit: (index: number) => void
  onChange: (index: number, field: keyof VariantInput, value: string) => void
  onDone: () => void
  onRemove: (index: number) => void
  onAdd: () => void
}) {
  return (
    <>
      <div className="av-product-variant-editor">
        {variants.map((variant, index) => (
          <section
            className="av-product-variant-row"
            key={index}
            aria-label={`Variant ${index + 1}`}
          >
            {editing === index ? (
              <VariantFields
                variant={variant}
                error={(field) => errors[`variant-${index}-${field}`]}
                onChange={(field, value) => onChange(index, field, value)}
                onDone={onDone}
                onRemove={() => onRemove(index)}
              />
            ) : (
              <button
                type="button"
                className="av-product-variant-summary"
                aria-label={`Edit variant ${variant.size}`}
                onClick={() => onEdit(index)}
              >
                <strong>
                  {productName} • {variant.size}
                </strong>
                <span>{variant.sku}</span>
              </button>
            )}
          </section>
        ))}
        {!variants.length && (
          <p className="av-product-no-variants">
            No variants configured. Add a variant or save the base product.
          </p>
        )}
      </div>
      <button type="button" className="av-product-add-variant" onClick={onAdd}>
        + Add Variant
      </button>
    </>
  )
}

function VariantFields({
  variant,
  error,
  onChange,
  onDone,
  onRemove,
}: {
  variant: VariantInput
  error: (field: keyof VariantInput) => string | undefined
  onChange: (field: keyof VariantInput, value: string) => void
  onDone: () => void
  onRemove: () => void
}) {
  return (
    <>
      <AccessField
        label="Variant size / label"
        required
        autoFocus
        value={variant.size}
        placeholder="e.g. 250 g"
        maxLength={productLimits.variantSize}
        error={error('size')}
        onChange={(value) => onChange('size', value)}
      />
      <AccessField
        label="Variant SKU"
        required
        value={variant.sku}
        placeholder="Unique variant SKU"
        maxLength={productLimits.sku}
        error={error('sku')}
        onChange={(value) => onChange('sku', value)}
      />
      <AccessField
        label="Barcode (optional)"
        value={variant.barcode}
        placeholder="Barcode number"
        maxLength={productLimits.barcode}
        error={error('barcode')}
        onChange={(value) => onChange('barcode', value)}
      />
      <button type="button" className="av-product-variant-done" onClick={onDone}>
        Done
      </button>
      <button type="button" className="av-product-remove-variant" onClick={onRemove}>
        Remove variant from draft
      </button>
    </>
  )
}
