import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { AdminIcon } from '../components/AdminIcon'
import { LoadingMessage, LoadProblem, PageEyebrow } from '../components/AdminPageParts'
import { AuditFilterBar } from '../components/AuditFilterBar'
import { AuditAnnouncement, AuditHistory } from '../components/AuditHistory'
import { AuditRecordDetails } from '../components/AuditRecordDetails'
import { useAdminData } from '../hooks/useAdminData'
import { useAuditDetails, useAuditPage } from '../hooks/useAuditLog'
import type {
  AdminAuditService,
  AuditFilters,
  AuditViewState,
  DemoAuditService,
  RealAuditService,
} from '../types/auditTypes'
import {
  auditPage,
  auditTimestamp,
  emptyAuditFilters,
  filterAuditEvents,
  filteredAuditSelection,
  realAuditPage,
} from '../utils/audit'
import '../styles/audit.css'

/** The API does not return a page after this one. */
const lastRealPage = 1000

type AuditProps<Service> = {
  service: Service
  theme: DashboardTheme
  view: AuditViewState
  onViewChange: (view: AuditViewState) => void
}

/** The security history. It can only be read: neither the page nor the API can change a record. */
export function AdminAuditLogs({
  service,
  theme,
  view,
  onViewChange,
  onReports,
}: AuditProps<AdminAuditService> & { onReports: () => void }) {
  const demo = service.mode === 'demo'
  const common = { theme, view, onViewChange }
  return (
    <main className="av-admin-content av-audit-content" id="admin-dashboard-content" tabIndex={-1}>
      <PageEyebrow
        section="ADMINISTRATION / A09"
        note={
          demo
            ? 'DEMO · Fictional records · Read-only preview'
            : 'REAL MODE · Account security events'
        }
      />
      <div className="av-access-title-row">
        <div>
          <h1>Audit &amp; Activity Logs</h1>
          <p>Review administrative and inventory activity records</p>
        </div>
        <div className="av-access-heading-actions">
          <button
            type="button"
            className="av-access-secondary av-audit-reports"
            onClick={onReports}
          >
            ← Reports &amp; Analytics
          </button>
        </div>
      </div>
      <div className="av-audit-banner" role="note">
        <AdminIcon name="referenceBanner" theme={theme} />
        <p>
          {demo
            ? 'Review account and inventory activity.'
            : 'Review recorded sign-in, account, and authorization activity.'}
        </p>
      </div>
      {service.mode === 'demo' ? (
        <DemoAuditLogs service={service} {...common} />
      ) : (
        <RealAuditLogs service={service} {...common} />
      )}
    </main>
  )
}

/** Real mode: the API searches, filters and pages the events. */
function RealAuditLogs({ service, theme, view, onViewChange }: AuditProps<RealAuditService>) {
  const list = useAuditPage(service, view)
  const page = list.page && realAuditPage(list.page, view.selectedId)
  const record = useAuditDetails(service, list.page, page?.selected?.id)
  const error = list.error ?? (record.accessLost ? record.error : undefined)
  const filter = (filters: AuditFilters) => onViewChange({ filters, page: 1, selectedId: null })
  return (
    <>
      <AuditFilterBar filters={view.filters} theme={theme} onChange={filter} />
      {list.loading && <LoadingMessage>Loading audit events…</LoadingMessage>}
      {error && <AuditProblem message={error} onRetry={list.retry} />}
      {page && !error && (
        <>
          <div className="av-audit-columns">
            <AuditHistory
              view={page}
              demo={false}
              theme={theme}
              lastAllowedPage={lastRealPage}
              onSelect={(selectedId) => onViewChange({ ...view, selectedId })}
              onPage={(next) =>
                onViewChange({
                  ...view,
                  page: next,
                  selectedId: null,
                  asOfUtc: list.page?.asOfUtc,
                })
              }
              onReset={() => filter({ ...emptyAuditFilters })}
            />
            <AuditRecordDetails
              event={record.details?.event ?? null}
              demo={false}
              loading={record.loading}
              error={record.error}
              changedFields={record.details?.changedFields}
              onRetry={record.retry}
            />
          </div>
          <p className="av-audit-policy-note" id="admin-audit-policy-note">
            The application adds records to this history. Times are shown in Asia/Colombo.
          </p>
          <AuditAnnouncement view={page} />
        </>
      )}
    </>
  )
}

/** Demo mode: all sample events are in the browser and are filtered here. */
function DemoAuditLogs({ service, theme, view, onViewChange }: AuditProps<DemoAuditService>) {
  const { state, data, retry } = useAdminData(
    service.getEvents,
    'Audit records are unavailable. No sample fallback is used.',
  )
  const eventsFor = (filters: AuditFilters) =>
    data ? filterAuditEvents(data.events, filters, data.asOf) : []
  const page = auditPage(eventsFor(view.filters), view.page, view.selectedId)
  const filter = (filters: AuditFilters) =>
    onViewChange({
      filters,
      ...filteredAuditSelection(eventsFor(filters), page.selected?.id ?? null),
    })
  return (
    <>
      <AuditFilterBar filters={view.filters} theme={theme} disabled={!data} onChange={filter} />
      {state.status === 'loading' && <LoadingMessage>Loading audit preview…</LoadingMessage>}
      {state.status === 'error' && <AuditProblem message={state.message} onRetry={retry} />}
      {data && (
        <>
          <div className="av-audit-columns">
            <AuditHistory
              view={page}
              demo
              theme={theme}
              onSelect={(selectedId) => onViewChange({ ...view, selectedId })}
              onPage={(next) => onViewChange({ ...view, page: next, selectedId: null })}
              onReset={() => filter({ ...emptyAuditFilters })}
            />
            <AuditRecordDetails event={page.selected} demo />
          </div>
          <p className="av-audit-policy-note" id="admin-audit-policy-note">
            APPEND-ONLY describes the intended backend policy. These fictional fixtures are a
            read-only preview, not captured activity, persisted backend logs or cryptographic tamper
            protection. Demo clock: {auditTimestamp(data.asOf)} (Asia/Colombo).
          </p>
          <AuditAnnouncement view={page} />
        </>
      )}
    </>
  )
}

function AuditProblem({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <LoadProblem title="Audit & Activity Logs unavailable" message={message} onRetry={onRetry} />
  )
}
