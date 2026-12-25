import type { DraftInput, Product } from '../types/domain'
import { formatLkr } from '../utils/dashboard'
import { priceToCents } from '../utils/drafts'
import { MAX_ORDER_LINES, MAX_QUANTITY, MIN_QUANTITY } from '../utils/purchaseOrderLimits'
import { FieldError } from './FieldError'
import { invalidProps, type DraftErrors } from './fieldErrors'

type OrderLineInput = DraftInput['lines'][number]

/** Works in cents, because adding decimal numbers such as 0.1 and 0.2 is not exact in JavaScript. */
function lineSubtotalLabel(line: OrderLineInput): string {
  const cents = priceToCents(line.unitPriceLkr)
  const quantity = Number(line.quantity)
  const isValid =
    cents !== null &&
    Number.isSafeInteger(quantity) &&
    quantity > 0 &&
    Number.isSafeInteger(quantity * cents)
  return isValid ? formatLkr((cents * quantity) / 100) : '—'
}

/** The product lines of a draft. Real drafts have no price, because it is entered when the order is issued. */
export function OrderLinesEditor({
  mode,
  lines,
  products,
  errors,
  disabled,
  onChange,
}: {
  mode: 'demo' | 'real'
  lines: OrderLineInput[]
  products: Product[]
  errors: DraftErrors
  disabled: boolean
  onChange: (lines: OrderLineInput[]) => void
}) {
  const updateLine = (index: number, field: keyof OrderLineInput, value: string) =>
    onChange(
      lines.map((line, lineIndex) => (lineIndex === index ? { ...line, [field]: value } : line)),
    )
  const cannotAdd = disabled || lines.length >= MAX_ORDER_LINES
  const addLine = () => onChange([...lines, { productId: '', quantity: '1', unitPriceLkr: '' }])
  return (
    <div className={mode === 'real' ? 'p-draft-lines' : undefined}>
      <button type="button" className="p-add-first-line" disabled={cannotAdd} onClick={addLine}>
        + Add product
      </button>
      <div className="p-line-header" aria-hidden="true">
        <span>PRODUCT / SKU</span>
        <span>QTY</span>
        {mode === 'demo' && (
          <>
            <span>UNIT PRICE (LKR)</span>
            <span>LINE SUBTOTAL</span>
          </>
        )}
        <span />
      </div>
      <ol className="p-edit-lines">
        {lines.map((line, index) => (
          <li key={index}>
            <label className="p-form-label">
              <span className="p01-sr-only">Product line {index + 1}</span>
              <select
                required
                disabled={disabled}
                aria-label={`Product line ${index + 1}`}
                {...invalidProps(errors, `lines.${index}.productId`)}
                value={line.productId}
                onChange={(event) => updateLine(index, 'productId', event.target.value)}
              >
                <option value="">Select product</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name} - {product.sku} / {product.unit}
                    {mode === 'real' && product.id.startsWith('prd-') ? ' (draft only)' : ''}
                  </option>
                ))}
              </select>
              <FieldError errors={errors} field={`lines.${index}.productId`} />
            </label>
            <label className="p-form-label">
              <span className="p01-sr-only">Quantity line {index + 1}</span>
              <input
                required
                type="number"
                min={MIN_QUANTITY}
                max={MAX_QUANTITY}
                step="1"
                aria-label={`Quantity line ${index + 1}`}
                {...invalidProps(errors, `lines.${index}.quantity`)}
                value={line.quantity}
                onChange={(event) => updateLine(index, 'quantity', event.target.value)}
              />
              <FieldError errors={errors} field={`lines.${index}.quantity`} />
            </label>
            {mode === 'demo' && (
              <>
                <label className="p-form-label">
                  <span className="p01-sr-only">Unit price line {index + 1}</span>
                  <input
                    required
                    type="text"
                    inputMode="decimal"
                    pattern="[0-9]+([.][0-9]{1,2})?"
                    aria-label={`Unit price line ${index + 1}`}
                    {...invalidProps(errors, `lines.${index}.unitPriceLkr`)}
                    placeholder="Enter price"
                    value={line.unitPriceLkr}
                    onChange={(event) => updateLine(index, 'unitPriceLkr', event.target.value)}
                  />
                  <FieldError errors={errors} field={`lines.${index}.unitPriceLkr`} />
                </label>
                <output aria-label={`Line ${index + 1} subtotal`}>{lineSubtotalLabel(line)}</output>
              </>
            )}
            <button
              type="button"
              aria-label={`Remove line ${index + 1}`}
              disabled={disabled || lines.length === 1}
              onClick={() => onChange(lines.filter((_, lineIndex) => lineIndex !== index))}
            >
              ×
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className="p-add-line" disabled={cannotAdd} onClick={addLine}>
        + Add another product
      </button>
    </div>
  )
}
