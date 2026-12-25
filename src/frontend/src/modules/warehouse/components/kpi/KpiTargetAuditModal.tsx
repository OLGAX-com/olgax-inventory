import { useWarehouse } from '../../data/warehouseStore'
import type { CSSProperties, ReactNode } from 'react'
import { formatKpiValue, formatThreshold } from '../../kpi/kpiCalculator'
import { useKpiTargetRevision } from '../../kpi/useKpiTargetRevision'
import { WarehouseIcon } from '../WarehouseIcons'

export function KpiTargetAuditModal({
  revision,
}: {
  revision: ReturnType<typeof useKpiTargetRevision>
}) {
  const { isRealMode } = useWarehouse()

  const { kpi } = revision
  if (!kpi) return null

  return (
    <div
      className="wm-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && revision.close()}
    >
      <div className="wm-modal-card" style={{ maxWidth: '580px' }}>
        <button type="button" className="wm-modal-close" onClick={() => revision.close()}>
          ×
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
          <span className="wm-dept-zone-badge" style={{ background: '#2563eb' }}>
            {kpi.category}
          </span>
          <span
            className="wm-status-pill wm-status-pill--warning"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
          >
            <WarehouseIcon name="shield" size={12} />
            Admin Audit Benchmark 🔒
          </span>
        </div>

        <h2 style={{ marginBottom: '4px' }}>{kpi.name}</h2>
        <p className="wm-modal-sub" style={{ marginBottom: '16px' }}>
          {kpi.description}
        </p>

        <div
          className="wm-notice-strip wm-notice-strip--blue"
          style={{ marginBottom: '20px', padding: '10px 14px' }}
        >
          <WarehouseIcon name="alert" size={16} />
          <span style={{ fontSize: '13px' }}>
            <strong>Audit Compliance Policy:</strong> KPI targets, score weighting, and threshold
            boundaries can only be edited by authorized{' '}
            <strong>Central Operations Admin / Audit</strong>. Warehouse Managers have view-only
            audit visibility.
          </span>
        </div>

        <div className="wm-form-grid-2" style={{ gap: '16px', marginBottom: '16px' }}>
          <AuditField
            label="AUDIT TARGET BENCHMARK"
            style={{ fontWeight: 700, fontSize: '16px', color: '#16a34a' }}
          >
            {formatKpiValue(kpi.targetValue, kpi.unit)}
          </AuditField>

          <AuditField label="SCORE WEIGHTING" style={{ fontWeight: 700, fontSize: '16px' }}>
            {kpi.weight}% of Total Score
          </AuditField>

          <AuditField
            label="GOOD THRESHOLD (BLUE)"
            style={{ fontWeight: 600, fontSize: '14px', color: '#2563eb' }}
          >
            {formatThreshold(kpi.thresholds.good, kpi)}
          </AuditField>

          <AuditField
            label="WARNING THRESHOLD (ORANGE)"
            style={{ fontWeight: 600, fontSize: '14px', color: '#d97706' }}
          >
            {formatThreshold(kpi.thresholds.warning, kpi)}
          </AuditField>
        </div>

        <AuditField
          label="CALCULATION FORMULA"
          spaced
          style={{ fontFamily: 'monospace', fontSize: '13px' }}
        >
          {kpi.formulaText}
        </AuditField>

        <AuditField label="ASSIGNED FACILITY" spaced style={{ fontSize: '13px' }}>
          Central Warehouse (WH_001) · Single Warehouse Scope
        </AuditField>

        <div className="wm-form-grid-2" style={{ gap: '12px', marginBottom: '16px' }}>
          <div className="wm-field">
            <label style={{ fontSize: '12px', color: 'var(--wm-muted)', fontWeight: 600 }}>
              PROPOSED NEW TARGET ({kpi.unit})
            </label>
            <input
              type="number"
              step="0.01"
              min={isRealMode ? 0 : undefined}
              max={isRealMode && kpi.unit === '%' ? 100 : undefined}
              className="wm-input"
              value={revision.target}
              onChange={(e) => revision.setTarget(e.target.value)}
            />
          </div>
          <div className="wm-field">
            <label style={{ fontSize: '12px', color: 'var(--wm-muted)', fontWeight: 600 }}>
              AUDIT JUSTIFICATION
            </label>
            <input
              type="text"
              className="wm-input"
              maxLength={500}
              value={revision.reason}
              onChange={(e) => revision.setReason(e.target.value)}
            />
          </div>
        </div>

        {revision.latestRequest && (
          <div className="wm-notice-strip" style={{ marginBottom: '16px' }}>
            <WarehouseIcon name="shield" size={14} />
            <span style={{ fontSize: '12.5px' }}>
              Latest submitted audit request: target {revision.latestRequest.requestedTarget} (
              {revision.latestRequest.status}).
            </span>
          </div>
        )}

        <div className="wm-modal-btn-row">
          <button
            type="button"
            className="wm-btn wm-btn--outline"
            disabled={revision.submitting || !revision.isValid}
            onClick={() => void revision.submit()}
          >
            {revision.submitting ? 'Submitting…' : 'Request Target Revision'}
          </button>
          <button type="button" className="wm-btn wm-btn--primary" onClick={() => revision.close()}>
            Close Audit Specification
          </button>
        </div>
      </div>
    </div>
  )
}

function AuditField({
  label,
  style,
  spaced = false,
  children,
}: {
  label: string
  style: CSSProperties
  spaced?: boolean
  children: ReactNode
}) {
  return (
    <div className="wm-field" style={spaced ? { marginBottom: '16px' } : undefined}>
      <label style={{ fontSize: '12px', color: 'var(--wm-muted)', fontWeight: 600 }}>{label}</label>
      <div
        style={{
          padding: '10px 14px',
          borderRadius: '8px',
          background: 'var(--wm-bg-muted, rgba(0,0,0,0.03))',
          border: '1px solid var(--wm-border)',
          ...style,
        }}
      >
        {children}
      </div>
    </div>
  )
}
