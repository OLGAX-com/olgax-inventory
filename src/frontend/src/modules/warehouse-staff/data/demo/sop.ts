import type {
  WarehouseSopDepartmentScore,
  WarehouseSopFinding,
} from '../../types/warehouseStaffTypes'

export const initialSopScorecards: WarehouseSopDepartmentScore[] = [
  {
    department: 'Vegetable & Fresh Foods',
    symbol: '🍎',
    score: '19 / 25',
    status: 'Needs attention',
    movement: '25 base − 9 deductions + 3 restored',
    zones: 'Zone A · Fruits & Vegetables\nZone D · Dairy & Chilled Products',
    focus: 'Bulk-bin cleanliness, freshness and expiry checks.',
  },
  {
    department: 'Dry department',
    symbol: '🌾',
    score: '22 / 25',
    status: 'Improving',
    movement: '25 base − 5 deductions + 2 restored',
    zones:
      'Zone C · Grocery & Dry Products\nZone G · Beverages\nZone H · Personal Care & Health\nZone I · Household Products\nZone J · Other Products',
    focus: 'Date labels, pest checks and food/non-food separation.',
  },
  {
    department: 'Meat & Seafood',
    symbol: '🥩',
    score: '18 / 25',
    status: 'Critical findings',
    movement: '25 base − 7 deductions + 0 restored',
    zones: 'Zone B · Meat & Seafood\nZone E · Frozen Products',
    focus: 'Raw-product segregation, leakage and freezer records.',
  },
  {
    department: 'Hot Kitchen',
    symbol: '🥐',
    score: '21 / 25',
    status: 'Needs action',
    movement: '25 base − 4 deductions + 0 restored',
    zones: 'Zone F · Bakery & Prepared Food',
    focus: 'Preparation-area hygiene and completed shift checks.',
  },
]

export const initialSopFindings: WarehouseSopFinding[] = [
  {
    id: 'SOP-F-01',
    title: 'Expired produce in bulk bin',
    reference: 'SOP-02 · Expiry control',
    department: 'Vegetable & Fresh Foods',
    zone: 'Zone A · Fruits & Vegetables',
    points: -5,
    status: 'Critical',
    actionLabel: 'Fix & submit  →',
    containmentAction: 'Immediately remove expired fruits to quarantine bin and document waste.',
  },
  {
    id: 'SOP-F-02',
    title: 'Household products beside food stock',
    reference: 'SOP-04 · Segregation',
    department: 'Dry department',
    zone: 'Zone I · Household Products',
    points: -2,
    status: 'Assigned',
    actionLabel: 'Fix & submit  →',
    containmentAction:
      'Move bleach and chemical detergents to chemical rack I-04 away from cereals.',
  },
  {
    id: 'SOP-F-03',
    title: 'Raw seafood leakage risk',
    reference: 'SOP-05 · Safe separation',
    department: 'Meat & Seafood',
    zone: 'Zone B · Meat & Seafood',
    points: -4,
    status: 'Assigned',
    actionLabel: 'Fix & submit  →',
    containmentAction: 'Store in catch trays below poultry and disinfect bottom rack.',
  },
  {
    id: 'SOP-F-04',
    title: 'Freezer inspection log incomplete',
    reference: 'SOP-06 · Record keeping',
    department: 'Meat & Seafood',
    zone: 'Zone E · Frozen Products',
    points: -3,
    status: 'Awaiting admin review',
    actionLabel: 'View submission  →',
    evidenceNote:
      'Digital temperature log sheet updated with morning and afternoon readings (-18°C).',
    evidenceSubmittedAt: '18 Nov, 16:40',
    containmentAction: 'Updated temperature chart attached to door and digital logger checked.',
  },
  {
    id: 'SOP-F-05',
    title: 'Handwashing check not recorded',
    reference: 'SOP-07 · Prep-area hygiene',
    department: 'Hot Kitchen',
    zone: 'Zone F · Bakery & Prepared Food',
    points: -4,
    status: 'Warning',
    actionLabel: 'Fix & submit  →',
    containmentAction: 'Re-fill hand sanitiser unit and sign morning hygiene checklist.',
  },
  {
    id: 'SOP-F-06',
    title: 'Bulk produce bins not clean',
    reference: 'SOP-01 · Bulk-bin hygiene',
    department: 'Vegetable & Fresh Foods',
    zone: 'Zone A · Fruits & Vegetables',
    points: -4,
    status: 'Verified correction',
    actionLabel: 'View verification  →',
    evidenceNote: 'All produce crates pressure-washed, sanitised and dried.',
    evidenceSubmittedAt: '17 Nov, 11:20',
  },
  {
    id: 'SOP-F-07',
    title: 'Date labels missing on stock',
    reference: 'SOP-03 · Date identification',
    department: 'Dry department',
    zone: 'Zone C · Grocery & Dry Products',
    points: -3,
    status: 'Verified correction',
    actionLabel: 'View verification  →',
    evidenceNote: 'All 40 cartons verified with printed expiry labels.',
    evidenceSubmittedAt: '17 Nov, 14:15',
  },
]

export const demoSopImprovements = [
  {
    marks: '+4 marks restored',
    title: 'Bulk produce bins not clean (SOP-01)',
    place: 'Department: Vegetable & Fresh Foods · Zone A',
    correctiveAction:
      'All produce crates were pressure-washed with food-grade disinfectant, completely dried, and re-lined.',
    verified: 'Verified on 17 Nov, 11:20 by Central Auditor K. Perera',
  },
  {
    marks: '+2 marks restored',
    title: 'Date labels missing on stock (SOP-03)',
    place: 'Department: Dry department · Zone C',
    correctiveAction:
      '40 cartons verified with printed thermal date tags with batch numbers clearly visible.',
    verified: 'Verified on 17 Nov, 14:15 by Central Auditor K. Perera',
  },
]

export const demoSopWarnings = [
  {
    sop: 'SOP-02',
    critical: true,
    badge: 'Critical Warning',
    title: 'Expired produce in bulk bin',
    detail:
      'Found expired batch in Bin A-04. Immediate quarantine required within 2 hours of audit notice.',
    place: 'Department: Vegetable & Fresh Foods (Zone A)',
    action: 'Resolve Warning',
  },
  {
    sop: 'SOP-05',
    critical: true,
    badge: 'Critical Warning',
    title: 'Raw seafood leakage risk',
    detail:
      'Drip tray in Zone B Meat chiller missing overflow lining. Risk of cross-contamination.',
    place: 'Department: Meat & Seafood (Zone B)',
    action: 'Resolve Warning',
  },
  {
    sop: 'SOP-07',
    critical: false,
    badge: 'Hygiene Warning',
    title: 'Handwashing check not recorded',
    detail:
      'Shift log missing morning entry for hot kitchen staff entrance. Supervisor sign-off mandatory.',
    place: 'Department: Hot Kitchen (Zone F)',
    action: 'Sign Shift Log',
  },
]

export const demoSopChecklist = [
  {
    title: 'SOP-01 · Bulk-bin hygiene & crate cleanliness',
    description: 'Wash and disinfect produce crates before refilling with fresh stock.',
  },
  {
    title: 'SOP-02 · Expiry date monitoring & FIFO rotation',
    description: 'Rotate oldest goods to front. Quarantine items within 48h of expiry.',
  },
  {
    title: 'SOP-03 · Date identification & barcode labels',
    description: 'Every stored carton must have visible thermal label and SKU barcode.',
  },
  {
    title: 'SOP-04 · Chemical & Food Segregation',
    description: 'Store cleaning liquids on isolated lower shelves in Zone I only.',
  },
  {
    title: 'SOP-05 · Meat & Seafood drip tray containment',
    description: 'Never store raw poultry directly above prepared foods or fish.',
  },
  {
    title: 'SOP-06 · Chiller & Freezer temperature logging',
    description: 'Log freezer temperatures morning and evening (-18°C target).',
  },
]
