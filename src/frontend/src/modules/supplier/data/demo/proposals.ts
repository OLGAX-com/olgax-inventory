import type { Offer } from '../../types/portal'

export const sampleProduct: Offer = {
  name: 'Premium Ceylon Green Tea 100g',
  sku: 'LT-GT-100',
  category: 'Tea & Beverages',
  unit: 'Pack · 100 g',
  brand: 'LankaTrade Select',
  origin: 'Sri Lanka',
  description:
    'Premium Sri Lankan green tea from high-grown leaves. Naturally refreshing, sealed in a food-grade 100 g pack. Suitable for supermarket beverage aisles and daily retail.',
  price: '1250',
  moq: '60',
  stock: '500',
  lead: '5 working days',
  shelf: '18 months · cool & dry',
  validity: '30 days from submission',
  message:
    'We can provide a sample batch for evaluation and stable pricing for repeat orders. Please review this proposed product.',
}
export const sampleProposals = [
  {
    id: 'PROP-203',
    name: 'Highland Arabica Coffee 250g',
    sku: 'LT-AC-250',
    price: 'LKR 1,950 / pack',
    date: '21 Oct 2026',
    status: 'Pending review',
  },
  {
    id: 'PROP-202',
    name: 'Organic Coconut Oil 500ml',
    sku: 'LT-CO-500',
    price: 'LKR 1,890 / bottle',
    date: '17 Oct 2026',
    status: 'Approved',
  },
  {
    id: 'PROP-201',
    name: 'Herbal Oat Biscuits 200g',
    sku: 'LT-HB-200',
    price: 'LKR 680 / pack',
    date: '12 Oct 2026',
    status: 'Revision asked',
  },
]
export const proposalTone = (status: string) =>
  status === 'Approved' ? 'green' : status === 'Pending review' ? 'orange' : 'blue'
