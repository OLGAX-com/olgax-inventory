import type { AuditSnapshot } from '../../types/auditTypes.ts'

// Static fictional examples, not captured from the app or persisted as backend audit logs.
export const auditData: AuditSnapshot = {
  asOf: '2026-10-22T23:59:59.999+05:30',
  events: [
    { id: 'LOG-001', title: 'User role assignment reviewed', action: 'USER_ROLE_REVIEWED', type: 'accounts', actor: 'Demo Administrator', actorRole: 'Administrator', entity: 'UserAccount', recordId: 'USR-DEMO-014', timestamp: '2026-10-22T10:45:00+05:30', comparison: null },
    { id: 'LOG-002', title: 'Product variant metadata updated', action: 'PRODUCT_VARIANT_UPDATED', type: 'catalog', actor: 'Demo Administrator', actorRole: 'Administrator', entity: 'ProductVariant', recordId: 'PV-DEMO-008', timestamp: '2026-10-22T09:20:00+05:30', comparison: { field: 'Variant label', before: '250g', after: '250 g' } },
    { id: 'LOG-003', title: 'Stock adjustment request submitted', action: 'STOCK_ADJUSTMENT_REQUESTED', type: 'inventory', actor: 'Demo Warehouse Staff', actorRole: 'Warehouse Staff', entity: 'StockAdjustmentRequest', recordId: 'ADJ-DEMO-003', timestamp: '2026-10-21T15:15:00+05:30', comparison: null },
    { id: 'LOG-004', title: 'Purchase order status changed', action: 'PURCHASE_ORDER_STATUS_CHANGED', type: 'purchasing', actor: 'Demo Purchasing Officer', actorRole: 'Purchasing Officer', entity: 'PurchaseOrder', recordId: 'PO-DEMO-027', timestamp: '2026-10-21T11:30:00+05:30', comparison: null },
    { id: 'LOG-005', title: 'Branch location record edited', action: 'LOCATION_UPDATED', type: 'locations', actor: 'Demo Administrator', actorRole: 'Administrator', entity: 'BranchLocation', recordId: 'LOC-DEMO-001', timestamp: '2026-10-20T16:40:00+05:30', comparison: null },
    // Explicit older records enable historical filtering/pagination. Dates are never rebased.
    { id: 'LOG-006', title: 'Product variant metadata reviewed', action: 'PRODUCT_VARIANT_REVIEWED', type: 'catalog', actor: 'Demo Catalog Reviewer', actorRole: 'Administrator', entity: 'ProductVariant', recordId: 'PV-DEMO-012', timestamp: '2026-10-14T13:10:00+05:30', comparison: null },
    { id: 'LOG-007', title: 'Branch location record reviewed', action: 'LOCATION_REVIEWED', type: 'locations', actor: 'Demo Location Reviewer', actorRole: 'Administrator', entity: 'BranchLocation', recordId: 'LOC-DEMO-002', timestamp: '2026-10-12T08:30:00+05:30', comparison: null },
    { id: 'LOG-008', title: 'User role assignment reviewed', action: 'USER_ROLE_REVIEWED', type: 'accounts', actor: 'Demo Account Reviewer', actorRole: 'Administrator', entity: 'UserAccount', recordId: 'USR-DEMO-018', timestamp: '2026-10-10T12:15:00+05:30', comparison: null },
    { id: 'LOG-009', title: 'Stock adjustment request reviewed', action: 'STOCK_ADJUSTMENT_REVIEWED', type: 'inventory', actor: 'Demo Warehouse Manager', actorRole: 'Warehouse Manager', entity: 'StockAdjustmentRequest', recordId: 'ADJ-DEMO-009', timestamp: '2026-10-02T14:25:00+05:30', comparison: null },
    { id: 'LOG-010', title: 'Purchase order record reviewed', action: 'PURCHASE_ORDER_REVIEWED', type: 'purchasing', actor: 'Demo Purchasing Reviewer', actorRole: 'Purchasing Manager', entity: 'PurchaseOrder', recordId: 'PO-DEMO-019', timestamp: '2026-09-28T10:00:00+05:30', comparison: null },
    { id: 'LOG-011', title: 'User account record reviewed', action: 'USER_ACCOUNT_REVIEWED', type: 'accounts', actor: 'Demo Account Reviewer', actorRole: 'Administrator', entity: 'UserAccount', recordId: 'USR-DEMO-011', timestamp: '2026-09-01T09:00:00+05:30', comparison: null },
    { id: 'LOG-012', title: 'Branch location record reviewed', action: 'LOCATION_REVIEWED', type: 'locations', actor: 'Demo Location Reviewer', actorRole: 'Administrator', entity: 'BranchLocation', recordId: 'LOC-DEMO-003', timestamp: '2026-08-05T15:00:00+05:30', comparison: null },
  ],
}
