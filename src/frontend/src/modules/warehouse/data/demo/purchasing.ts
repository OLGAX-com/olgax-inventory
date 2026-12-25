import type {
  GoodsReceiptApi,
  ReplenishmentRequestApi,
} from '../../../../services/api/warehouseApiTypes'

export const initialReplenishments: ReplenishmentRequestApi[] = [
  {
    id: 'RPL-2042',
    items: 'Araliya Rice 5kg, Kotmale Milk 1L',
    qty: '150 units',
    date: '18 Oct 2026',
    to: 'Sakith Wijesinghe',
    status: 'Approved',
    notes: '',
  },
  {
    id: 'RPL-2041',
    items: 'Brown Sugar 1kg, Watawala Tea 200g',
    qty: '120 units · 160 units',
    date: '17 Oct 2026',
    to: 'Sakith Wijesinghe',
    status: 'In Progress',
    notes: '',
  },
  {
    id: 'RPL-2040',
    items: 'Flour 1kg, Eggs 10pk',
    qty: '180 units',
    date: '15 Oct 2026',
    to: 'Sakith Wijesinghe',
    status: 'Received',
    notes: '',
  },
]

export const initialGoodsReceipts: GoodsReceiptApi[] = [
  {
    ref: 'RCV-2042',
    linked: 'RPL-2042',
    items: 'Araliya Rice 5kg, Kotmale Milk 1L',
    qty: '150 units',
    date: '19 Oct 2026',
    status: 'Received',
    supplier: '',
    receivedBy: '',
  },
  {
    ref: 'RCV-2041',
    linked: 'RPL-2041',
    items: 'Brown Sugar 1kg, Watawala Tea 200g',
    qty: '120 units · 160 units',
    date: '19 Oct 2026',
    status: 'Partially Received',
    supplier: '',
    receivedBy: '',
  },
  {
    ref: 'RCV-2040',
    linked: 'RPL-2040',
    items: 'Flour 1kg, Eggs 10pk',
    qty: '180 units',
    date: '18 Oct 2026',
    status: 'Received',
    supplier: '',
    receivedBy: '',
  },
]
