import { useState, type CSSProperties } from 'react'
import type { AdminProductService, CatalogSnapshot } from '../types/productTypes'
import type { CatalogReference, ReferenceKind } from '../types/referenceTypes'
import { referenceLabels } from '../types/referenceTypes'
import { linkedProducts, ReferenceValidationError } from '../utils/references'
import { AccessBadge, AccessErrors, AdminDialog } from './AccessUI'

export function ReferenceActions({
  kind,
  record,
  position,
  onClose,
  onChoose,
}: {
  kind: ReferenceKind
  record: CatalogReference
  position: CSSProperties
  onClose: () => void
  onChoose: (action: 'view' | 'edit' | 'usage' | 'status') => void
}) {
  const label = referenceLabels[kind]
  return (
    <AdminDialog
      title={record.name}
      subtitle={`${label} management`}
      onClose={onClose}
      className="av-reference-actions"
      style={position}
    >
      <button
        type="button"
        className="av-reference-menu-close"
        aria-label="Close reference actions"
        onClick={onClose}
      >
        ×
      </button>
      <div
        className="av-reference-action-list"
        onKeyDown={(event) => {
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
          const buttons = [...event.currentTarget.querySelectorAll('button')],
            current = buttons.indexOf(document.activeElement as HTMLButtonElement)
          const next =
            event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? buttons.length - 1
                : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
          event.preventDefault()
          buttons[next]?.focus()
        }}
      >
        <button type="button" onClick={() => onChoose('view')}>
          {kind === 'units' ? 'View Unit Details' : 'View Details'}
        </button>
        <button type="button" onClick={() => onChoose('edit')}>
          Edit {label}
        </button>
        <button type="button" onClick={() => onChoose('usage')}>
          {kind === 'units' ? 'View Product Usage' : 'View Linked Products'}
        </button>
        <button
          type="button"
          className={record.status === 'Active' ? 'av-reference-deactivate' : ''}
          onClick={() => onChoose('status')}
        >
          {record.status === 'Active' ? 'Deactivate' : 'Activate'} {label}
        </button>
      </div>
      <p>Demo only · changes stay in memory.</p>
    </AdminDialog>
  )
}

export function ReferenceDetails({
  kind,
  record,
  data,
  usageOnly,
  onClose,
}: {
  kind: ReferenceKind
  record: CatalogReference
  data: CatalogSnapshot
  usageOnly: boolean
  onClose: () => void
}) {
  const products = linkedProducts(data, kind, record.id)
  return (
    <AdminDialog
      title={usageOnly ? `${record.name} — product usage` : `${referenceLabels[kind]} Details`}
      subtitle="Fictional catalog references and linked demo products."
      onClose={onClose}
      className="av-reference-details"
    >
      {!usageOnly && (
        <dl>
          {[
            ['Name', record.name],
            ['Code', record.code],
            ['Status', record.status],
            ...(kind === 'units'
              ? [
                  ['Measurement type', record.measurementType ?? 'Not configured'],
                  ['Conversion note', record.conversion || 'Not specified'],
                ]
              : [['Description', record.description || 'Not specified']]),
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <h3>Linked products ({products.length})</h3>
      <ul>
        {products.map((product) => (
          <li key={product.id}>
            <strong>{product.name}</strong>
            <span>{product.sku}</span>
            <AccessBadge value={product.status} />
          </li>
        ))}
      </ul>
      {!products.length && <p>No demo products currently use this reference.</p>}
      {kind === 'units' && (
        <p>
          Usage covers product base units. Conversion notes are descriptive; no quantities are
          recalculated.
        </p>
      )}
      <button type="button" className="av-access-cancel" onClick={onClose}>
        Close
      </button>
    </AdminDialog>
  )
}

export function ReferenceStatusDialog({
  kind,
  record,
  data,
  service,
  onClose,
  onSaved,
}: {
  kind: ReferenceKind
  record: CatalogReference
  data: CatalogSnapshot
  service: AdminProductService
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const next = record.status === 'Active' ? 'Inactive' : 'Active',
    blocked = next === 'Inactive' && linkedProducts(data, kind, record.id).length > 0
  const [errors, setErrors] = useState<Record<string, string>>({}),
    [saving, setSaving] = useState(false)
  const submit = async () => {
    if (saving || blocked) return
    setSaving(true)
    setErrors({})
    try {
      await service.setReferenceStatus(kind, record.id, next)
      await onSaved()
      onClose()
    } catch (error) {
      setErrors(
        error instanceof ReferenceValidationError
          ? error.fields
          : { form: error instanceof Error ? error.message : 'The demo status was not changed.' },
      )
    } finally {
      setSaving(false)
    }
  }
  return (
    <AdminDialog
      title={
        blocked
          ? 'Deactivation blocked'
          : `${next === 'Active' ? 'Activate' : 'Deactivate'} ${referenceLabels[kind]}`
      }
      subtitle={record.name}
      onClose={onClose}
      className="av-reference-confirm"
    >
      <p>
        {blocked
          ? `This reference is linked to ${linkedProducts(data, kind, record.id).length} demo products. Reassign their category, brand or base unit before deactivating it. No status was changed.`
          : `Set this demo reference to ${next}? Changes stay in memory and do not affect a live backend.`}
      </p>
      <AccessErrors errors={errors} />
      <div className="av-access-dialog-actions">
        <button type="button" className="av-access-cancel" disabled={saving} onClick={onClose}>
          {blocked ? 'Close' : 'Cancel'}
        </button>
        {!blocked && (
          <button type="button" className="av-access-primary" disabled={saving} onClick={submit}>
            {saving ? 'Saving demo…' : next === 'Active' ? 'Activate' : 'Deactivate'}
          </button>
        )}
      </div>
    </AdminDialog>
  )
}
