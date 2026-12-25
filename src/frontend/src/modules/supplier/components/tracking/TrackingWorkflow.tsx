import { Panel, StepList } from '../ui/SupplierUI'

export function TrackingWorkflow() {
  return (
    <Panel title="Tracking Workflow" subtitle="Status changes are reported by authorized roles.">
      <StepList
        steps={[
          ['Purchasing Manager issues order', 'PO accepted by supplier'],
          ['Supplier prepares & dispatches', 'Manually confirm dispatch status'],
          ['Purchasing Manager notified', 'After supplier confirms update'],
          ['Warehouse verifies receipt', 'Receiving staff accepts/flags goods'],
        ]}
      />
    </Panel>
  )
}
