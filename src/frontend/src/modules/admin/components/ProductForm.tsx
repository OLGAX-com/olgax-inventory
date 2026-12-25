import { useState, type FormEvent } from 'react'
import type {
  AdminProductService,
  CatalogOption,
  CatalogProduct,
  CatalogSnapshot,
  ProductInput,
  VariantInput,
} from '../types/productTypes'
import { productStatuses } from '../types/productTypes'
import {
  emptyProductInput,
  ProductValidationError,
  validateProduct,
  validateVariants,
} from '../utils/products'
import { AccessErrors, AccessField, AdminDialog } from './AccessUI'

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
  const [step, setStep] = useState(variantsOnly ? 1 : 0)
  const [input, setInput] = useState<ProductInput>(() =>
    product ? { ...product } : { ...emptyProductInput },
  )
  const [variants, setVariants] = useState<VariantInput[]>(() =>
    structuredClone(product?.variants ?? []),
  )
  const [editing, setEditing] = useState<number | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({}),
    [saving, setSaving] = useState(false)
  const change = (key: keyof ProductInput, value: string) => {
    setInput((previous) => ({ ...previous, [key]: value }))
    setErrors({})
  }
  const changeVariant = (index: number, key: keyof VariantInput, value: string) => {
    setVariants((previous) =>
      previous.map((variant, at) => (at === index ? { ...variant, [key]: value } : variant)),
    )
    setErrors({})
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    const invalid = validateProduct(input, data, product?.id)
    if (Object.keys(invalid).length) {
      setErrors(invalid)
      setStep(0)
      return
    }
    if (step === 0) {
      setErrors({})
      setStep(1)
      return
    }
    const variantErrors = validateVariants(variants, input.sku, data, product?.id)
    if (Object.keys(variantErrors).length) {
      setErrors(variantErrors)
      setEditing(Number(Object.keys(variantErrors)[0].split('-')[1]))
      return
    }
    setErrors({})
    setSaving(true)
    try {
      const saved = product
        ? await service.updateProduct(product.id, input, variants)
        : await service.createProduct(input, variants)
      await onSaved(saved)
      onClose()
    } catch (error) {
      setErrors(
        error instanceof ProductValidationError
          ? error.fields
          : { form: error instanceof Error ? error.message : 'Could not save the product. Retry.' },
      )
    } finally {
      setSaving(false)
    }
  }
  const fields: {
    key: keyof ProductInput
    label: string
    placeholder?: string
    required?: boolean
    maxLength?: number
    readOnly?: boolean
    options?: CatalogOption[]
  }[] = [
    {
      key: 'name',
      label: 'Product Name',
      placeholder: 'Enter product name',
      required: true,
      maxLength: 120,
    },
    {
      key: 'sku',
      label: 'Product Code / SKU',
      placeholder: 'Unique product code',
      required: true,
      maxLength: 64,
    },
    {
      key: 'categoryId',
      label: 'Category',
      placeholder: 'Select category',
      required: true,
      options: data.categories.filter((item) => item.status === 'Active'),
    },
    {
      key: 'brandId',
      label: 'Brand',
      placeholder: 'Not specified',
      options: data.brands.filter((item) => item.status === 'Active'),
    },
    {
      key: 'supplierId',
      label: service.mode === 'real' ? 'Supplier (not available)' : 'Supplier',
      placeholder:
        service.mode === 'real' ? 'Supplier integration is not available' : 'Not specified',
      options: data.suppliers,
      readOnly: service.mode === 'real',
    },
    {
      key: 'baseUnitId',
      label: 'Base Unit',
      placeholder: 'Select a unit',
      required: true,
      options: data.units
        .filter((item) => item.status === 'Active')
        .map((item) => ({ id: item.id, name: `${item.name} (${item.code})` })),
    },
    { key: 'packaging', label: 'Packaging', placeholder: 'Bag / Bottle / Box', maxLength: 80 },
    {
      key: 'status',
      label: 'Status',
      options: productStatuses.map((value) => ({ id: value, name: value })),
    },
  ]
  return (
    <AdminDialog
      title={step === 1 ? 'Manage Variants' : product ? 'Edit Product' : 'Add New Product'}
      subtitle={
        step === 1
          ? 'Each variant has a unique inventory SKU.'
          : product
            ? `Update the selected ${product.name} product.`
            : 'Define a product in the centralized catalog.'
      }
      onClose={onClose}
      className={`av-product-form av-product-form--${step === 0 ? 'details' : 'variants'}`}
    >
      <form noValidate onSubmit={submit}>
        {step === 0 ? (
          <>
            <div className="av-product-fields">
              {fields.map((field) => (
                <AccessField
                  key={field.key}
                  label={field.label}
                  value={input[field.key]}
                  onChange={(value) => change(field.key, value)}
                  required={field.required}
                  placeholder={field.placeholder}
                  maxLength={field.maxLength}
                  error={errors[field.key]}
                  autoFocus={field.key === 'name'}
                  readOnly={field.readOnly}
                >
                  {field.options && (
                    <>
                      <option value="">{field.placeholder ?? 'Select status'}</option>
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
            <h3 className="av-product-variants-heading">VARIANTS</h3>
            <p className="av-product-form-hint">
              {product
                ? `${variants.length} variants linked to ${input.name}`
                : 'Configure sizes and unique variant SKUs next.'}
            </p>
          </>
        ) : (
          <>
            <div className="av-product-variant-editor">
              {variants.map((variant, index) => (
                <section
                  className="av-product-variant-row"
                  key={index}
                  aria-label={`Variant ${index + 1}`}
                >
                  {editing === index ? (
                    <>
                      <AccessField
                        label="Variant size / label"
                        required
                        autoFocus
                        value={variant.size}
                        placeholder="e.g. 250 g"
                        maxLength={80}
                        error={errors[`variant-${index}-size`]}
                        onChange={(value) => changeVariant(index, 'size', value)}
                      />
                      <AccessField
                        label="Variant SKU"
                        required
                        value={variant.sku}
                        placeholder="Unique variant SKU"
                        maxLength={64}
                        error={errors[`variant-${index}-sku`]}
                        onChange={(value) => changeVariant(index, 'sku', value)}
                      />
                      <AccessField
                        label="Barcode (optional)"
                        value={variant.barcode}
                        placeholder="Demo barcode"
                        maxLength={64}
                        error={errors[`variant-${index}-barcode`]}
                        onChange={(value) => changeVariant(index, 'barcode', value)}
                      />
                      <button
                        type="button"
                        className="av-product-variant-done"
                        onClick={() => {
                          const invalid = validateVariants(variants, input.sku, data, product?.id)
                          setErrors(invalid)
                          if (!Object.keys(invalid).length) setEditing(null)
                        }}
                      >
                        Done
                      </button>
                      <button
                        type="button"
                        className="av-product-remove-variant"
                        onClick={() => {
                          setVariants((previous) => previous.filter((_, at) => at !== index))
                          setEditing(null)
                          setErrors({})
                        }}
                      >
                        Remove variant from draft
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="av-product-variant-summary"
                      aria-label={`Edit variant ${variant.size}`}
                      onClick={() => setEditing(index)}
                    >
                      <strong>
                        {input.name} • {variant.size}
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
            <button
              type="button"
              className="av-product-add-variant"
              onClick={() => {
                setVariants((previous) => [...previous, { size: '', sku: '', barcode: '' }])
                setEditing(variants.length)
                setErrors({})
              }}
            >
              + Add Variant
            </button>
            <p className="av-product-form-hint av-product-variant-hint">
              Variant size and SKU should be validated before saving.
              {service.mode !== 'real' && (
                <span>Demo only. Changes stay in memory; no live catalog or stock is changed.</span>
              )}
            </p>
          </>
        )}
        <AccessErrors errors={errors} />
        <footer className="av-access-dialog-actions">
          <button
            type="button"
            className="av-access-cancel"
            disabled={saving}
            onClick={() => {
              if (step === 1 && !variantsOnly) {
                setStep(0)
                setErrors({})
              } else onClose()
            }}
          >
            {step === 0 ? 'Cancel' : 'Back'}
          </button>
          <button type="submit" className="av-access-primary" disabled={saving}>
            {saving
              ? service.mode === 'real'
                ? 'Saving…'
                : 'Saving demo…'
              : step === 0
                ? product
                  ? 'Continue to Variants'
                  : 'Next: Manage Variants'
                : 'Save Product'}
          </button>
        </footer>
      </form>
    </AdminDialog>
  )
}
