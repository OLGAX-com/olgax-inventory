import type { ScreenId } from '../domain'
import { Panel } from '../components/WorkspaceUI'
import { screenNames } from '../utils/workspace'

const missingContracts: Partial<Record<ScreenId, string>> = {
  P02: 'Warehouse-owned stock levels, reorder thresholds, and a confirmed replenishment contract are not connected to Purchasing.',
  P03: 'Approved report definitions and complete persisted order, receipt, and financial records are not available.',
  P06: 'Supplier-owned catalog, quotation, availability, and price-history APIs are not available.',
  P07: 'Branch purchase-request and Supplier proposal contracts are not connected.',
  P08: 'The API currently exposes only your Drafts. Historical order states, receipt evidence, and approved supplier-performance measures are unavailable.',
  P09: 'A shared, server-authorized private chat API is not available. REAL mode will not simulate message delivery.',
  P10Settings: 'Real profile and account-security changes require the Administration-owned APIs and policies. Demo settings are not used in REAL mode.',
  P11: 'Supplier shipment updates, Warehouse receipt verification, and invoice records are not connected to Purchasing REAL APIs.',
}

export function RealFeatureUnavailable({ screen, onBack }: { screen: ScreenId; onBack: () => void }) {
  return <Panel title={`${screenNames[screen]} unavailable in REAL mode`}>
    <p>{missingContracts[screen] ?? 'The required Purchasing API contract is not implemented.'}</p>
    <p>No demonstration data or simulated success is shown here.</p>
    <button type="button" onClick={onBack}>Back to saved Drafts</button>
  </Panel>
}
