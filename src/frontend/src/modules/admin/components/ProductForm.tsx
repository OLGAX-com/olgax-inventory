import { useState, type FormEvent } from 'react'
import { useFormSave } from '../hooks/useFormSave'
import {
  productStatuses,
  type AdminProductService,
  type CatalogOption,
  type CatalogProduct,
  type CatalogSnapshot,
  type ProductInput,
  type VariantInput,
} from '../types/productTypes'
import { nameLimit, productLimits } from '../utils/adminLimits'
import { hasErrors, type FieldErrors } from '../utils/fieldErrors'
import { emptyProductInput, validateProduct, validateVariants } from '../utils/products'
import { AccessErrors, AccessField, AdminDialog } from './AccessUI'
import { VariantEditor } from './VariantEditor'

/** Adds or edits a product in two steps: the details and the variants. */
export function ProductForm({
  data,
  product,
  variantsOnly = false,
  service,
  onClose,
  onSaved,
}: {
  data: CatalogSnapshot
  product?: CatalogProduct
  variantsOnly?: boolean
  service: AdminProductService
  onClose: () => void
  onSaved: (product: CatalogProduct) => Promise<void>
}) {
  const [step, setStep] = useState<'details' | 'variants'>(variantsOnly ? 'variants' : 'details')
  const [input, setInput] = useState<ProductInput>(() =>
    product ? { ...product } : { ...emptyProductInput },
  )
  const [variants, setVariants] = useState<VariantInput[]>(() =>
    structuredClone(product?.variants ?? []),
  )
  const [editing, setEditing] = useState<number | null>(null)
  const { errors, setErrors, saving, save } = useFormSave('Could not save the product. Retry.')
  const real = service.mode === 'real'
  const onDetails = step === 'details'

  const change = (key: keyof ProductInput, value: string) => {
    setInput((previous) => ({ ...previous, [key]: value }))
    setErrors({})
  }
  const checkVariants = () => validateVariants(variants, input.sku, data, product?.id)
  const finishVariant = () => {
    const invalid = checkVariants()
    setErrors(invalid)
    if (!hasErrors(invalid)) setEditing(null)
  }
  const changeVariants = (next: VariantInput[], open: number | null) => {
    setVariants(next)
    setEditing(open)
    setErrors({})
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const invalid = validateProduct(input, data, product?.id)
    setErrors(invalid)
    if (hasErrors(invalid)) return setStep('details')
    if (onDetails) return setStep('variants')

    const variantErrors = checkVariants()
    setErrors(variantErrors)
    if (hasErrors(variantErrors)) return setEditing(firstWrongVariant(variantErrors))

    void save(async () => {
      const saved = product
        ? await service.updateProduct(product.id, input, variants)
        : await service.createProduct(input, variants)
      await onSaved(saved)
      onClose()
    })
  }
  function goBack() {
    if (onDetails || variantsOnly) return onClose()
    setStep('details')
    setErrors({})
  }
  function submitLabel() {
    if (saving) return 'Saving…'
    if (!onDetails) return 'Save Product'
    return product ? 'Continue to Variants' : 'Next: Manage Variants'
  }
  const texts = onDetails
    ? {
        title: product ? 'Edit Product' : 'Add New Product',
        subtitle: product
          ? `Update the selected ${product.name} product.`
          : 'Define a product in the centralized catalog.',
      }
    : { title: 'Manage Variants', subtitle: 'Each variant has a unique inventory SKU.' }

  return (
    <AdminDialog
      title={texts.title}
      subtitle={texts.subtitle}
      onClose={onClose}
      className={`av-product-form av-product-form--${step}`}
    >
      <form noValidate onSubmit={submit}>
        {onDetails ? (
          <>
            <ProductFields
              data={data}
              real={real}
              input={input}
              errors={errors}
              onChange={change}
            />
            <h3 className="av-product-variants-heading">VARIANTS</h3>
            <p className="av-product-form-hint">
              {product
                ? `${variants.length} variants linked to ${input.name}`
                : 'Configure sizes and unique variant SKUs next.'}
            </p>
          </>
        ) : (
          <>
            <VariantEditor
              productName={input.name}
              variants={variants}
              editing={editing}
              errors={errors}
              onEdit={setEditing}
              onChange={(index, field, value) =>
                changeVariants(
                  variants.map((variant, at) =>
                    at === index ? { ...variant, [field]: value } : variant,
                  ),
                  index,
                )
              }
              onDone={finishVariant}
              onRemove={(index) =>
                changeVariants(
                  variants.filter((_, at) => at !== index),
                  null,
                )
              }
              onAdd={() =>
                changeVariants([...variants, { size: '', sku: '', barcode: '' }], variants.length)
              }
            />
            <p className="av-product-form-hint av-product-variant-hint">
              Variant size and SKU should be validated before saving.
              {!real && (
                <span>Demo only. Changes stay in memory; no live catalog or stock is changed.</span>
              )}
            </p>
          </>
        )}
        <AccessErrors errors={errors} />
        <footer className="av-access-dialog-actions">
          <button type="button" className="av-access-cancel" disabled={saving} onClick={goBack}>
            {onDetails ? 'Cancel' : 'Back'}
          </button>
          <button type="submit" className="av-access-primary" disabled={saving}>
            {submitLabel()}
          </button>
        </footer>
      </form>
    </AdminDialog>
  )
}

/** The error keys look like "variant-2-sku". The number is the position in the list. */
const firstWrongVariant = (errors: FieldErrors) => Number(Object.keys(errors)[0].split('-')[1])

type ProductField = {
  key: keyof ProductInput
  label: string
  placeholder: string
  required?: boolean
  maxLength?: number
  readOnly?: boolean
  options?: CatalogOption[]
}

function productFields(data: CatalogSnapshot, real: boolean): ProductField[] {
  const active = <T extends { status: string }>(records: T[]) =>
    records.filter((record) => record.status === 'Active')
  return [
    {
      key: 'name',
      label: 'Product Name',
      placeholder: 'Enter product name',
      required: true,
      maxLength: nameLimit,
    },
    {
      key: 'sku',
      label: 'Product Code / SKU',
      placeholder: 'Unique product code',
      required: true,
      maxLength: productLimits.sku,
    },
    {
      key: 'categoryId',
      label: 'Category',
      placeholder: 'Select category',
      required: true,
      options: active(data.categories),
    },
    {
      key: 'brandId',
      label: 'Brand',
      placeholder: 'Not specified',
      options: active(data.brands),
    },
    {
      // The product API stores no supplier, so the field is only for the sample data.
      key: 'supplierId',
      label: real ? 'Supplier (not available)' : 'Supplier',
      placeholder: real ? 'Supplier integration is not available' : 'Not specified',
      options: data.suppliers,
      readOnly: real,
    },
    {
      key: 'baseUnitId',
      label: 'Base Unit',
      placeholder: 'Select a unit',
      required: true,
      options: active(data.units).map((unit) => ({
        id: unit.id,
        name: `${unit.name} (${unit.code})`,
      })),
    },
    {
      key: 'packaging',
      label: 'Packaging',
      placeholder: 'Bag / Bottle / Box',
      maxLength: productLimits.packaging,
    },
    {
      key: 'status',
      label: 'Status',
      placeholder: 'Select status',
      options: productStatuses.map((status) => ({ id: status, name: status })),
    },
  ]
}

function ProductFields({
  data,
  real,
  input,
  errors,
  onChange,
}: {
  data: CatalogSnapshot
  real: boolean
  input: ProductInput
  errors: FieldErrors
  onChange: (key: keyof ProductInput, value: string) => void
}) {
  return (
    <div className="av-product-fields">
      {productFields(data, real).map((field) => (
        <AccessField
          key={field.key}
          label={field.label}
          value={input[field.key]}
          onChange={(value) => onChange(field.key, value)}
          required={field.required}
          placeholder={field.placeholder}
          maxLength={field.maxLength}
          error={errors[field.key]}
          autoFocus={field.key === 'name'}
          readOnly={field.readOnly}
        >
          {field.options && (
            <>
              <option value="">{field.placeholder}</option>
              {field.options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </>
          )}
        </AccessField>
      ))}
    </div>
  )
}
