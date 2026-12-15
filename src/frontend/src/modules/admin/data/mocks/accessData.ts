import type { AccessSnapshot, DirectoryAccount, DirectoryRole, PermissionKey, PermissionSetting } from '../../types/accessTypes.ts'

export const existingPermissionKeys: PermissionKey[] = ['userAccounts', 'productCatalog', 'branchInventory', 'stockRequests', 'stockAdjustments', 'reportsAudit']
export const newRolePermissionKeys: PermissionKey[] = ['userAccounts', 'productCatalog', 'purchaseOrders', 'branchInventory', 'warehouseTransfers', 'reportsAudit']
export const unconfiguredPermissions = (keys: PermissionKey[]): PermissionSetting[] => keys.map(key => ({ key, level: null }))

// Figma's six display roles are separate from the application's seven login roles.
// Only the Branch Staff sample has illustrated permissions. Others are unconfigured.
const roles: DirectoryRole[] = [
  { id: 'administrator', name: 'Administrator', description: 'System settings and audit', scope: 'Organization-wide', icon: 'roleAdmin', permissions: unconfiguredPermissions(existingPermissionKeys), origin: 'fixture' },
  { id: 'branch-manager', name: 'Branch Manager', description: 'Branch-scoped operations', scope: 'Branch Level', icon: 'roleBranch', permissions: unconfiguredPermissions(existingPermissionKeys), origin: 'fixture' },
  { id: 'purchasing-officer', name: 'Purchasing Officer', description: 'Supplier and PO management', scope: null, icon: 'rolePurchasing', permissions: unconfiguredPermissions(existingPermissionKeys), origin: 'fixture' },
  { id: 'warehouse-staff', name: 'Warehouse Staff', description: 'Warehouse operations', scope: 'Warehouse Level', icon: 'roleWarehouse', permissions: unconfiguredPermissions(existingPermissionKeys), origin: 'fixture' },
  { id: 'supplier-user', name: 'Supplier User', description: 'Supplier portal access', scope: null, icon: 'rolePeople', permissions: unconfiguredPermissions(existingPermissionKeys), origin: 'fixture' },
  { id: 'branch-staff', name: 'Branch Staff', description: 'Branch stock operations', scope: 'Branch Level', icon: 'rolePeople', origin: 'fixture', permissions: [
    { key: 'userAccounts', level: 'No Access' }, { key: 'productCatalog', level: 'View Only' }, { key: 'branchInventory', level: 'View Only' },
    { key: 'stockRequests', level: 'Create & View' }, { key: 'stockAdjustments', level: 'Request Only' }, { key: 'reportsAudit', level: 'No Access' },
  ] },
]

// Public fictional records. Four visible rows reproduce the reference; the rest
// make its 18-account, 17-non-admin, two-pending and five-page totals real in DEMO.
const accounts: DirectoryAccount[] = [
  { id: 'U001', name: 'Demo Administrator', email: 'admin@aurevix.example', roleId: 'administrator', locationId: 'hq', department: 'Administration', status: 'Active' },
  { id: 'U002', name: 'Dilini Fernando', email: 'dilini@aurevix.example', roleId: 'branch-manager', locationId: 'branch-01', department: 'Branch 01', status: 'Active' },
  { id: 'U003', name: 'Kasun Silva', email: 'kasun@aurevix.example', roleId: 'purchasing-officer', locationId: 'hq', department: 'Purchasing', status: 'Active' },
  { id: 'U004', name: 'Tharushi Jayawardena', email: 'tharushi@aurevix.example', roleId: 'warehouse-staff', locationId: 'central', department: 'Warehouse', status: 'Active' },
  { id: 'U005', name: 'Amaya Perera', email: 'amaya@partner.example', roleId: 'supplier-user', locationId: 'external', department: 'External', status: 'Pending' },
  { id: 'U006', name: 'Nimal Perera', email: 'nimal@aurevix.example', roleId: 'branch-staff', locationId: 'branch-01', department: 'Branch 01', status: 'Active' },
  { id: 'U007', name: 'Sanduni Silva', email: 'sanduni@aurevix.example', roleId: 'branch-manager', locationId: 'branch-02', department: 'Branch 02', status: 'Active' },
  { id: 'U008', name: 'Ruwan Jayasinghe', email: 'ruwan@aurevix.example', roleId: 'warehouse-staff', locationId: 'central', department: 'Warehouse', status: 'Active' },
  { id: 'U009', name: 'Thilini Dias', email: 'thilini@aurevix.example', roleId: 'purchasing-officer', locationId: 'hq', department: 'Purchasing', status: 'Active' },
  { id: 'U010', name: 'Malith Senanayake', email: 'malith@partner.example', roleId: 'supplier-user', locationId: 'external', department: 'External', status: 'Active' },
  { id: 'U011', name: 'Ishani Fernando', email: 'ishani@aurevix.example', roleId: 'branch-staff', locationId: 'branch-02', department: 'Branch 02', status: 'Active' },
  { id: 'U012', name: 'Kavisha De Silva', email: 'kavisha@aurevix.example', roleId: 'warehouse-staff', locationId: 'central', department: 'Warehouse', status: 'Inactive' },
  { id: 'U013', name: 'Dinesh Perera', email: 'dinesh@aurevix.example', roleId: 'branch-staff', locationId: 'branch-01', department: 'Branch 01', status: 'Active' },
  { id: 'U014', name: 'Devika Silva', email: 'devika@partner.example', roleId: 'supplier-user', locationId: 'external', department: 'External', status: 'Pending' },
  { id: 'U015', name: 'Asanka Dias', email: 'asanka@aurevix.example', roleId: 'purchasing-officer', locationId: 'hq', department: 'Purchasing', status: 'Active' },
  { id: 'U016', name: 'Pavithra Fernando', email: 'pavithra@aurevix.example', roleId: 'branch-staff', locationId: 'branch-02', department: 'Branch 02', status: 'Inactive' },
  { id: 'U017', name: 'Sahan Rodrigo', email: 'sahan@aurevix.example', roleId: 'warehouse-staff', locationId: 'central', department: 'Warehouse', status: 'Active' },
  { id: 'U018', name: 'Anjali Perera', email: 'anjali@aurevix.example', roleId: 'branch-staff', locationId: 'branch-01', department: 'Branch 01', status: 'Active' },
]

export const accessData: AccessSnapshot = { accounts, roles, locations: [
  { id: 'branch-01', name: 'Branch 01', internal: true, active: true },
  { id: 'hq', name: 'HQ / Main Branch', internal: true, active: true },
  { id: 'central', name: 'Central Warehouse', internal: true, active: true },
  { id: 'branch-02', name: 'Branch 02', internal: true, active: true },
  { id: 'external', name: 'External', internal: false, active: true },
] }
