import { useState } from 'react'
import { useWarehouse } from '../data/warehouseStore'
import { isValidKpiTarget } from './kpiCalculator'
import type { KpiDefinition } from './kpiTypes'

/** State of the target audit window: the open KPI, the proposed target and its reason. */
export function useKpiTargetRevision(notify: (notice: { title: string; desc: string }) => void) {
  const { kpiRevisionRequests, createKpiRevisionRequest, isRealMode } = useWarehouse()
  const [kpi, setKpi] = useState<KpiDefinition | null>(null)
  const [target, setTarget] = useState('')
  const [reason, setReason] = useState(
    isRealMode ? '' : 'Operational adjustment after recent warehouse audit cycle.',
  )
  const [submitting, setSubmitting] = useState(false)

  const isValid = kpi !== null && reason.trim() !== '' && isValidKpiTarget(target, kpi.unit)
  const latestRequest = isRealMode
    ? kpiRevisionRequests.find((request) => request.kpiCode === kpi?.code)
    : undefined

  const open = (definition: KpiDefinition) => {
    setTarget(String(definition.targetValue))
    if (isRealMode) setReason('')
    setKpi(definition)
  }

  const submit = async () => {
    if (!kpi || !isValid || submitting) return
    const requestedTarget = Number(target)
    setSubmitting(true)
    try {
      await createKpiRevisionRequest({
        kpiCode: kpi.code,
        kpiName: kpi.name,
        currentTarget: kpi.targetValue,
        requestedTarget,
        reason: reason.trim(),
      })
      notify({
        title: 'Audit Revision Request Logged',
        desc: `Formal request to adjust ${kpi.name} target (${kpi.targetValue} → ${requestedTarget}) has been saved for Operations Audit review.`,
      })
      setKpi(null)
    } catch (error) {
      notify({
        title: 'Revision Request Failed',
        desc: error instanceof Error ? error.message : 'Unable to submit target revision request.',
      })
    } finally {
      setSubmitting(false)
    }
  }

  return {
    kpi,
    target,
    setTarget,
    reason,
    setReason,
    submitting,
    isValid,
    latestRequest,
    open,
    close: () => setKpi(null),
    submit,
  }
}
