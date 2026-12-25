import type { CSSProperties } from 'react'
import { useFormSave } from '../hooks/useFormSave'
import type { AdminProductService, CatalogSnapshot } from '../types/productTypes'
import { referenceLabels, type CatalogReference, type ReferenceKind } from '../types/referenceTypes'
import { moveFocus } from '../utils/popups'
import { linkedProducts } from '../utils/references'
import { AccessBadge, AccessErrors, AdminDialog } from './AccessUI'
import { DetailList } from './AdminPageParts'

export type ReferenceAction = 'view' | 'edit' | 'usage' | 'status'

export function ReferenceActions({
  kind,
  record,
  demo,
  position,
  onClose,
  onChoose,
}: {
  kind: ReferenceKind
  record: CatalogReference
  demo: boolean
  position: CSSProperties
  onClose: () => void
  onChoose: (action: ReferenceAction) => void
}) {
  const label = referenceLabels[kind]
  const active = record.status === 'Active'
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
      <div className="av-reference-action-list" onKeyDown={(event) => moveFocus(event, 'wrap')}>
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
          className={active ? 'av-reference-deactivate' : ''}
          onClick={() => onChoose('status')}
        >
          {active ? 'Deactivate' : 'Activate'} {label}
        </button>
      </div>
      {demo && <p>Demo only · changes stay in memory.</p>}
    </AdminDialog>
  )
}

export function ReferenceDetails({
  kind,
  record,
  data,
  demo,
  usageOnly,
  onClose,
}: {
  kind: ReferenceKind
  record: CatalogReference
  data: CatalogSnapshot
  demo: boolean
  usageOnly: boolean
  onClose: () => void
}) {
  const products = linkedProducts(data, kind, record.id)
  const kindRows: [string, string][] =
    kind === 'units'
      ? [
          ['Measurement type', record.measurementType ?? 'Not configured'],
          ['Conversion note', record.conversion || 'Not specified'],
        ]
      : [['Description', record.description || 'Not specified']]
  return (
    <AdminDialog
      title={usageOnly ? `${record.name} — product usage` : `${referenceLabels[kind]} Details`}
      subtitle={
        demo
          ? 'Fictional catalog references and linked demo products.'
          : 'Catalog reference and its linked products.'
      }
      onClose={onClose}
      className="av-reference-details"
    >
      {!usageOnly && (
        <DetailList
          rows={[
            ['Name', record.name],
            ['Code', record.code],
            ['Status', record.status],
            ...kindRows,
          ]}
        />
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
      {!products.length && <p>No products currently use this reference.</p>}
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

/** Changes the status after a confirmation. A reference that products use cannot be deactivated. */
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
  const next = record.status === 'Active' ? 'Inactive' : 'Active'
  const verb = next === 'Active' ? 'Activate' : 'Deactivate'
  const productCount = linkedProducts(data, kind, record.id).length
  const blocked = next === 'Inactive' && productCount > 0
  const { errors, saving, save } = useFormSave('The status was not changed.')
  const submit = () =>
    save(async () => {
      await service.setReferenceStatus(kind, record.id, next)
      await onSaved()
      onClose()
    })
  const question =
    service.mode === 'real'
      ? `Set this reference to ${next}? The change is saved to the live catalog.`
      : `Set this demo reference to ${next}? Changes stay in memory and do not affect a live backend.`
  return (
    <AdminDialog
      title={blocked ? 'Deactivation blocked' : `${verb} ${referenceLabels[kind]}`}
      subtitle={record.name}
      onClose={onClose}
      className="av-reference-confirm"
    >
      <p>
        {blocked
          ? `This reference is linked to ${productCount} ${productCount === 1 ? 'product' : 'products'}. Reassign their category, brand or base unit before deactivating it. No status was changed.`
          : question}
      </p>
      <AccessErrors errors={errors} />
      <div className="av-access-dialog-actions">
        <button type="button" className="av-access-cancel" disabled={saving} onClick={onClose}>
          {blocked ? 'Close' : 'Cancel'}
        </button>
        {!blocked && (
          <button
            type="button"
            className="av-access-primary"
            disabled={saving}
            onClick={() => void submit()}
          >
            {saving ? 'Saving…' : verb}
          </button>
        )}
      </div>
    </AdminDialog>
  )
}
