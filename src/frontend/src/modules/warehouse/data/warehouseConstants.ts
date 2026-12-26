/**
 * Shared operational constants and lookup catalogs for Central Warehouse modules.
 * Centralizes configuration literals so Manager and Staff views consume one source of truth.
 */

export const WAREHOUSE_FACILITY_CODE = 'WH_001'
export const WAREHOUSE_FACILITY_NAME = 'Central Warehouse'
export const WAREHOUSE_FACILITY_PHONE = '011 555 0198'
export const PURCHASING_MANAGER_NAME = 'Sakith Wijesinghe'

/** Supported row-count options across paginated warehouse tables (default 4). */
export const PAGINATION_ROW_OPTIONS = [4, 8, 12, 20] as const
export const LOCATION_PAGINATION_ROW_OPTIONS = [4, 8, 12, 21] as const
export const DEFAULT_TABLE_ROWS = 4
export const DEFAULT_INVENTORY_ROWS = 8
export const DEFAULT_LOCATION_ROWS = 21

/** Branch destinations available for near-expiry or damaged clearance Quick Deals. */
export const BRANCH_DESTINATION_OPTIONS = [
  'All Branches',
  'Moratuwa Branch (BR-001)',
  'Kandy City Branch (BR-002)',
  'Galle Fort Branch (BR-003)',
  'Kurunegala Branch (BR-004)',
  'Negombo Coastal Branch (BR-005)',
] as const

/** Standardized reasons for branch clearance Quick Deals. */
export const QUICK_DEAL_REASONS = [
  'Lots of nearly expiry',
  'Fast clearance before expiry',
  'High batch stock volume',
  'Minor packaging / cosmetic damage',
  'Other',
] as const

/** Standardized reasons for supplier returns routed to the Purchasing Manager. */
export const RETURN_REASONS = [
  'Already expired stock return',
  'Near-expiry return before cutoff',
  'Damaged / packaging defect',
  'Supplier credit replacement claim',
  'Other',
] as const

/** Partner charity organizations for safe usable stock donations. */
export const CHARITY_ORGANIZATIONS = [
  'Colombo Food Bank',
  'Lanka Community Kitchen',
  'Sarvodaya Elder Care',
  'Other',
] as const

/** Certified waste disposal methods for expired or unrecoverable damaged items. */
export const DISPOSAL_METHODS = [
  'Certified Waste Contractor',
  'Municipal Organic / Composting',
  'Incineration / On-Site Destruction',
  'Hazardous / Cold-Chain Quarantine Disposal',
  'Other',
] as const

/** Standardized reasons required when logging permanent disposal write-offs. */
export const DISPOSAL_REASONS = [
  'Passed expiry date — unsafe for sale',
  'Spoiled / fungal / contaminated batch',
  'Damaged / unsealed packaging beyond recovery',
  'Regulatory compliance write-off',
  'Other',
] as const

/** Storage zone catalog metadata keyed by canonical zone code. */
export const WAREHOUSE_ZONE_DIRECTORY: Record<string, { name: string; category: string; emoji: string }> = {
  'ZONE-A': { name: 'Zone A · Fruits & Vegetables', category: 'Fruits & Vegetables', emoji: '🍎' },
  'ZONE-B': { name: 'Zone B · Meat & Seafood', category: 'Meat & Seafood', emoji: '🥩' },
  'ZONE-C': { name: 'Zone C · Grocery & Dry Products', category: 'Grocery & Dry Products', emoji: '🌾' },
  'ZONE-D': { name: 'Zone D · Dairy & Chilled Products', category: 'Dairy & Chilled Products', emoji: '🥛' },
  'ZONE-E': { name: 'Zone E · Frozen Products', category: 'Frozen Products', emoji: '🧊' },
  'ZONE-F': { name: 'Zone F · Bakery & Prepared Food', category: 'Bakery & Prepared Food', emoji: '🥖' },
  'ZONE-G': { name: 'Zone G · Beverages', category: 'Beverages', emoji: '🧃' },
  'ZONE-H': { name: 'Zone H · Personal Care & Health', category: 'Personal Care & Health', emoji: '🧼' },
  'ZONE-I': { name: 'Zone I · Household Products', category: 'Household Products', emoji: '🧹' },
  'ZONE-J': { name: 'Zone J · Other Products', category: 'Other Products', emoji: '📦' },
}
