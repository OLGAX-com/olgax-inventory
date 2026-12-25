import type { ExceptionDraft } from '../../services/staffRules'

export const demoInstructions = [
  {
    id: 'remove',
    title: 'Stop sale & remove expired stock',
    product: 'Fresh Cream · 200 ml',
    detail: 'Batch C-1910 · 8 units · Expired 19 Oct 2026',
    action: 'Accept Removal Task',
    status: 'Expired',
    tone: 'red',
    text: 'Isolate immediately. Stop sales and submit a removal record.',
  },
  {
    id: 'offer',
    title: 'Apply approved near-expiry offer',
    product: 'Fresh Milk · 1 L',
    detail: 'Batch M-2710 · 24 units · Expires 27 Oct 2026',
    action: 'Accept Offer Task',
    status: 'Near Expiry',
    tone: 'blue',
    text: 'Prioritize sale with the manager-approved offer before expiry.',
  },
  {
    id: 'inspection',
    title: 'Inspect & remove damaged products',
    product: 'Cleaning Liquid · 500 ml',
    detail: 'Batch CL-2410 · 2 damaged units · Shelf B2',
    action: 'Accept Inspection Task',
    status: 'Damaged',
    tone: 'blue',
    text: 'Quarantine affected stock, log damage and request disposal.',
  },
]

export const demoExceptionDraft: ExceptionDraft = {
  type: 'Damaged',
  sku: 'SKU-CL04',
  batch: 'CL-2410',
  quantity: '2',
  shelf: 'Shelf B2 · Moratuwa Branch',
  expiry: '',
  note: 'Two Cleaning Liquid bottles were found leaking on Shelf B2. Stock is isolated. Please advise on disposal or removal.',
}
