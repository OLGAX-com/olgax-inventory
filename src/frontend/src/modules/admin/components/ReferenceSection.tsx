import { useState } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import type { CatalogSnapshot } from '../types/productTypes'
import type { CatalogReference, MeasurementType, ReferenceKind } from '../types/referenceTypes'
import { linkedProducts, searchReferences } from '../utils/references'
import { AccessBadge } from './AccessUI'
import { AdminIcon } from './AdminIcon'

const sectionTexts = {
  categories: {
    title: 'Categories',
    icon: 'referenceCategory',
    add: 'Add category',
    search: 'Search categories',
  },
  brands: { title: 'Brands', icon: 'referenceBrand', add: 'Add brand', search: 'Search brands' },
  units: {
    title: 'Units of measure',
    icon: 'referenceUnit',
    add: 'Add unit',
    search: 'Search units',
  },
} as const

const measurementLabels: Record<MeasurementType, string> = {
  Count: 'Count-based',
  Weight: 'Weight-based',
  Volume: 'Volume-based',
  Packaging: 'Grouped unit',
}

/** One column: the search box, the records and the add button of categories, brands or units. */
export function ReferenceSection({
  kind,
  data,
  theme,
  openMenuId,
  onMenu,
  onAdd,
}: {
  kind: ReferenceKind
  data: CatalogSnapshot
  theme: DashboardTheme
  openMenuId?: string
  onMenu: (record: CatalogReference, button: HTMLButtonElement) => void
  onAdd: (button: HTMLButtonElement) => void
}) {
  const [query, setQuery] = useState('')
  const { title, icon, add, search } = sectionTexts[kind]
  const records = searchReferences(data[kind], query)
  const titleId = `admin-reference-${kind}-title`
  return (
    <section
      className={`av-reference-section av-reference-section--${kind}`}
      aria-labelledby={titleId}
    >
      <div className="av-reference-section-heading">
        <AdminIcon name={icon} theme={theme} />
        <h2 id={titleId}>{title}</h2>
      </div>
      <p className="av-reference-section-caption">
        Reference data
        <span className="av-dashboard-sr-only">
          {' '}
          · {data[kind].length} records. Scroll the list for more.
        </span>
      </p>
      <label className="av-reference-search">
        <AdminIcon name="referenceSearch" theme={theme} />
        <span className="av-dashboard-sr-only">{search}</span>
        <input
          type="search"
          placeholder={`${search}...`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <ul className="av-reference-list" aria-label={`${title} reference records`} tabIndex={0}>
        {records.map((record) => (
          <li key={record.id} data-reference-id={record.id}>
            <div className="av-reference-record-copy">
              <strong>{record.name}</strong>
              <RecordFacts kind={kind} record={record} data={data} />
            </div>
            <AccessBadge value={record.status} />
            <button
              type="button"
              className="av-reference-trigger"
              aria-label={`Actions for ${record.name}`}
              aria-haspopup="dialog"
              aria-expanded={openMenuId === record.id}
              onClick={(event) => onMenu(record, event.currentTarget)}
            >
              ···
            </button>
          </li>
        ))}
        {!records.length && (
          <li className="av-reference-empty" role="status">
            No references match your search.
          </li>
        )}
      </ul>
      <button
        type="button"
        className="av-access-primary av-reference-add"
        onClick={(event) => onAdd(event.currentTarget)}
      >
        {add}
        <AdminIcon name="forwardArrow" theme={theme} />
      </button>
    </section>
  )
}

function RecordFacts({
  kind,
  record,
  data,
}: {
  kind: ReferenceKind
  record: CatalogReference
  data: CatalogSnapshot
}) {
  if (kind !== 'units')
    return (
      <>
        <p>
          {record.code} · {record.status}
        </p>
        <small>Linked products: {linkedProducts(data, kind, record.id).length}</small>
      </>
    )
  const measurement = record.measurementType && measurementLabels[record.measurementType]
  return (
    <>
      <p>
        {record.code} · {measurement ?? 'Not configured'}
      </p>
      <small>{record.conversion || 'No conversion configured'}</small>
    </>
  )
}
