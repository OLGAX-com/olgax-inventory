import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import type { AdminProductService, CatalogSnapshot } from '../types/productTypes'
import type { CatalogReference, ReferenceKind } from '../types/referenceTypes'
import { linkedProducts, searchReferences } from '../utils/references'
import { AccessBadge } from '../components/AccessUI'
import { AdminIcon } from '../components/AdminIcon'
import { ReferenceForm } from '../components/ReferenceForm'
import {
  ReferenceActions,
  ReferenceDetails,
  ReferenceStatusDialog,
} from '../components/ReferenceDialogs'
import '../styles/references.css'

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: CatalogSnapshot }
type Dialog = {
  kind: ReferenceKind
  action: 'add' | 'menu' | 'view' | 'edit' | 'usage' | 'status'
  id?: string
  position?: CSSProperties
}
const sections = [
  {
    kind: 'categories',
    title: 'Categories',
    icon: 'referenceCategory',
    add: 'Add category',
    search: 'Search categories...',
  },
  {
    kind: 'brands',
    title: 'Brands',
    icon: 'referenceBrand',
    add: 'Add brand',
    search: 'Search brands...',
  },
  {
    kind: 'units',
    title: 'Units of measure',
    icon: 'referenceUnit',
    add: 'Add unit',
    search: 'Search units...',
  },
] as const
const typeLabels = {
  Count: 'Count-based',
  Weight: 'Weight-based',
  Volume: 'Volume-based',
  Packaging: 'Grouped unit',
}

function ReferenceSection({
  kind,
  title,
  icon,
  add,
  search,
  data,
  theme,
  activeDialog,
  onOpen,
}: (typeof sections)[number] & {
  data: CatalogSnapshot
  theme: DashboardTheme
  activeDialog: Dialog | null
  onOpen: (dialog: Dialog, trigger: HTMLButtonElement) => void
}) {
  const [query, setQuery] = useState('')
  const records = searchReferences(data[kind], query)
  return (
    <section
      className={`av-reference-section av-reference-section--${kind}`}
      aria-labelledby={`admin-reference-${kind}-title`}
    >
      <div className="av-reference-section-heading">
        <AdminIcon name={icon} theme={theme} />
        <h2 id={`admin-reference-${kind}-title`}>{title}</h2>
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
        <span className="av-dashboard-sr-only">{search.replace('...', '')}</span>
        <input
          type="search"
          placeholder={search}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <ul className="av-reference-list" aria-label={`${title} reference records`} tabIndex={0}>
        {records.map((record) => (
          <li key={record.id} data-reference-id={record.id}>
            <div className="av-reference-record-copy">
              <strong>{record.name}</strong>
              <p>
                {record.code} ·{' '}
                {kind === 'units'
                  ? record.measurementType
                    ? typeLabels[record.measurementType]
                    : 'Not configured'
                  : record.status}
              </p>
              <small>
                {kind === 'units'
                  ? record.conversion || 'No conversion configured'
                  : `Linked products: ${linkedProducts(data, kind, record.id).length}`}
              </small>
            </div>
            <AccessBadge value={record.status} />
            <button
              type="button"
              className="av-reference-trigger"
              aria-label={`Actions for ${record.name}`}
              aria-haspopup="dialog"
              aria-expanded={
                activeDialog?.action === 'menu' &&
                activeDialog.kind === kind &&
                activeDialog.id === record.id
              }
              onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect()
                onOpen(
                  {
                    kind,
                    id: record.id,
                    action: 'menu',
                    position: {
                      left: Math.max(16, Math.min(rect.right - 310, innerWidth - 326)),
                      top: Math.max(16, Math.min(rect.bottom + 6, innerHeight - 321)),
                    },
                  },
                  event.currentTarget,
                )
              }}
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
        onClick={(event) => onOpen({ kind, action: 'add' }, event.currentTarget)}
      >
        {add}
        <AdminIcon name="forwardArrow" theme={theme} />
      </button>
    </section>
  )
}

export function AdminReferences({
  service,
  theme,
  onCatalog,
}: {
  service: AdminProductService
  theme: DashboardTheme
  onCatalog: () => void
}) {
  const [state, setState] = useState<State>({ status: 'loading' }),
    [attempt, setAttempt] = useState(0)
  const [dialog, setDialog] = useState<Dialog | null>(null),
    [message, setMessage] = useState('')
  const origin = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    let active = true
    service
      .getCatalog()
      .then((data) => {
        if (active) setState({ status: 'ready', data })
      })
      .catch((error) => {
        if (active)
          setState({
            status: 'error',
            message:
              error instanceof Error
                ? error.message
                : 'Reference data is unavailable. No changes were saved.',
          })
      })
    return () => {
      active = false
    }
  }, [service, attempt])
  const close = () => {
    setDialog(null)
    requestAnimationFrame(() => {
      if (origin.current?.isConnected) origin.current.focus({ preventScroll: true })
    })
  }
  const open = (next: Dialog, trigger: HTMLButtonElement) => {
    trigger.focus()
    origin.current = trigger
    setDialog(next)
  }
  const saved = async () => {
    setState({ status: 'ready', data: await service.getCatalog() })
    setMessage(
      service.mode === 'real'
        ? 'Catalog reference saved to the live database.'
        : 'Demo reference saved in memory. Product choices are updated; no backend or stock data was changed.',
    )
  }
  const data = state.status === 'ready' ? state.data : null
  const record: CatalogReference | undefined =
    dialog && data ? data[dialog.kind].find((item) => item.id === dialog.id) : undefined
  return (
    <main
      className="av-admin-content av-reference-content"
      id="admin-dashboard-content"
      tabIndex={-1}
    >
      <div className="av-access-eyebrow-row">
        <p className="av-admin-eyebrow">ADMINISTRATION / A08</p>
        <span className="av-access-demo-label">
          {data
            ? service.mode === 'real'
              ? 'REAL MODE · Live catalog references'
              : 'DEMO · Fictional data · Changes stay in memory'
            : 'CATALOG REFERENCES'}
        </span>
      </div>
      <div className="av-access-title-row">
        <div>
          <h1>Categories, Brands &amp; Units</h1>
          <p>Maintain standardized catalog reference data</p>
        </div>
        <div className="av-access-heading-actions">
          <button
            type="button"
            className="av-access-secondary av-reference-back"
            onClick={onCatalog}
          >
            ← Product Catalog
          </button>
        </div>
      </div>
      <div className="av-reference-preview" role="note">
        <AdminIcon name="referenceBanner" theme={theme} />
        <p>Organize product categories, brands and units.</p>
      </div>
      {state.status === 'loading' && (
        <p className="av-admin-load-state" role="status">
          Loading catalog reference data…
        </p>
      )}
      {state.status === 'error' && (
        <div className="av-admin-load-state" role="alert">
          <h2>Catalog references unavailable</h2>
          <p>{state.message}</p>
          <button
            type="button"
            onClick={() => {
              setState({ status: 'loading' })
              setAttempt((value) => value + 1)
            }}
          >
            Retry
          </button>
        </div>
      )}
      {data && (
        <div className="av-reference-columns">
          {sections.map((section) => (
            <ReferenceSection
              key={section.kind}
              {...section}
              data={data}
              theme={theme}
              activeDialog={dialog}
              onOpen={open}
            />
          ))}
        </div>
      )}
      {data && dialog && (dialog.action === 'add' || record) && (
        <>
          {(dialog.action === 'add' || dialog.action === 'edit') && (
            <ReferenceForm
              key={`${dialog.kind}-${dialog.action}-${dialog.id}`}
              kind={dialog.kind}
              record={record}
              data={data}
              service={service}
              theme={theme}
              onClose={close}
              onSaved={saved}
            />
          )}
          {record && dialog.action === 'menu' && (
            <ReferenceActions
              kind={dialog.kind}
              record={record}
              position={dialog.position ?? {}}
              onClose={close}
              onChoose={(action) => setDialog((previous) => previous && { ...previous, action })}
            />
          )}
          {record && (dialog.action === 'view' || dialog.action === 'usage') && (
            <ReferenceDetails
              key={dialog.action}
              kind={dialog.kind}
              record={record}
              data={data}
              usageOnly={dialog.action === 'usage'}
              onClose={close}
            />
          )}
          {record && dialog.action === 'status' && (
            <ReferenceStatusDialog
              kind={dialog.kind}
              record={record}
              data={data}
              service={service}
              onClose={close}
              onSaved={saved}
            />
          )}
        </>
      )}
      <div className="av-access-feedback" role="status" aria-live="polite">
        {message && (
          <>
            <span>{message}</span>
            <button
              type="button"
              aria-label="Dismiss reference feedback"
              onClick={() => setMessage('')}
            >
              ×
            </button>
          </>
        )}
      </div>
    </main>
  )
}
