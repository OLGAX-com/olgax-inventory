import { useState, type CSSProperties } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { AdminIcon } from '../components/AdminIcon'
import {
  LoadingMessage,
  LoadProblem,
  PageEyebrow,
  PageFeedback,
} from '../components/AdminPageParts'
import {
  ReferenceActions,
  ReferenceDetails,
  ReferenceStatusDialog,
  type ReferenceAction,
} from '../components/ReferenceDialogs'
import { ReferenceForm } from '../components/ReferenceForm'
import { ReferenceSection } from '../components/ReferenceSection'
import { useAdminData } from '../hooks/useAdminData'
import { useDialogFocus } from '../hooks/useDialogFocus'
import type { AdminProductService } from '../types/productTypes'
import type { ReferenceKind } from '../types/referenceTypes'
import { popupPosition } from '../utils/popups'
import '../styles/references.css'

const kinds: ReferenceKind[] = ['categories', 'brands', 'units']

type Dialog = { kind: ReferenceKind } & (
  | { action: 'add' }
  | { action: 'menu'; id: string; position: CSSProperties }
  | { action: ReferenceAction; id: string }
)

/** Categories, brands and units that the products use. */
export function AdminReferences({
  service,
  theme,
  onCatalog,
}: {
  service: AdminProductService
  theme: DashboardTheme
  onCatalog: () => void
}) {
  const { state, data, reload, retry } = useAdminData(
    service.getCatalog,
    'Reference data is unavailable. No changes were saved.',
  )
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [message, setMessage] = useState('')
  const focus = useDialogFocus()
  const demo = service.mode !== 'real'

  const open = (next: Dialog, trigger: HTMLButtonElement) => {
    focus.remember(trigger)
    setDialog(next)
  }
  const close = () => {
    setDialog(null)
    focus.restore()
  }
  const showSaved = async () => {
    await reload()
    setMessage(
      demo
        ? 'Demo reference saved in memory. Product choices are updated; no backend or stock data was changed.'
        : 'Catalog reference saved to the live database.',
    )
  }

  function currentDialog() {
    if (!data || !dialog) return null
    const { kind } = dialog
    const common = { kind, data, service, onClose: close }
    if (dialog.action === 'add')
      return <ReferenceForm {...common} theme={theme} onSaved={showSaved} />
    const record = data[kind].find((item) => item.id === dialog.id)
    if (!record) return null
    switch (dialog.action) {
      case 'menu':
        return (
          <ReferenceActions
            kind={kind}
            record={record}
            demo={demo}
            position={dialog.position}
            onClose={close}
            onChoose={(action) => setDialog({ kind, action, id: record.id })}
          />
        )
      case 'edit':
        return <ReferenceForm {...common} record={record} theme={theme} onSaved={showSaved} />
      case 'status':
        return <ReferenceStatusDialog {...common} record={record} onSaved={showSaved} />
      default:
        return (
          <ReferenceDetails
            kind={kind}
            record={record}
            data={data}
            demo={demo}
            usageOnly={dialog.action === 'usage'}
            onClose={close}
          />
        )
    }
  }
  const modeNote = demo
    ? 'DEMO · Fictional data · Changes stay in memory'
    : 'REAL MODE · Live catalog references'

  return (
    <main
      className="av-admin-content av-reference-content"
      id="admin-dashboard-content"
      tabIndex={-1}
    >
      <PageEyebrow section="ADMINISTRATION / A08" note={data ? modeNote : 'CATALOG REFERENCES'} />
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
        <LoadingMessage>Loading catalog reference data…</LoadingMessage>
      )}
      {state.status === 'error' && (
        <LoadProblem
          title="Catalog references unavailable"
          message={state.message}
          onRetry={retry}
        />
      )}
      {data && (
        <div className="av-reference-columns">
          {kinds.map((kind) => (
            <ReferenceSection
              key={kind}
              kind={kind}
              data={data}
              theme={theme}
              openMenuId={dialog?.action === 'menu' && dialog.kind === kind ? dialog.id : undefined}
              onMenu={(record, button) =>
                open(
                  {
                    kind,
                    action: 'menu',
                    id: record.id,
                    position: popupPosition(button, { width: 310, height: 321 }),
                  },
                  button,
                )
              }
              onAdd={(button) => open({ kind, action: 'add' }, button)}
            />
          ))}
        </div>
      )}
      {currentDialog()}
      <PageFeedback
        message={message}
        closeLabel="Dismiss reference feedback"
        onClose={() => setMessage('')}
      />
    </main>
  )
}
