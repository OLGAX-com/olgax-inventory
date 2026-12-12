import type { CatalogSnapshot, VariantInput } from '../../types/productTypes.ts'

const variants = (sku: string, sizes: [string, string][], prefix: string): VariantInput[] => sizes.map(([size, suffix], index) => ({ size, sku: `${sku}-${suffix}`, barcode: `${prefix}${index + 1}` }))
// Fictional A07 records, completely separate from Purchasing and stock fixtures.
export const productData: CatalogSnapshot = {
  categories: [
    { id: 'grocery', name: 'Grocery', code: 'CAT-001', description: 'Fictional grocery category.', status: 'Active' },
    { id: 'household', name: 'Household', code: 'CAT-002', description: 'Fictional household category.', status: 'Active' },
    { id: 'personal-care', name: 'Personal Care', code: 'CAT-003', description: '', status: 'Active' },
    { id: 'beverages', name: 'Beverages', code: 'CAT-004', description: '', status: 'Active' },
    { id: 'snacks', name: 'Snacks', code: 'CAT-005', description: 'Existing A07 demo category.', status: 'Active' },
  ],
  brands: [
    { id: 'alpha', name: 'Brand Alpha', code: 'BR-001', description: 'Fictional brand.', status: 'Active' },
    { id: 'beta', name: 'Brand Beta', code: 'BR-002', description: 'Fictional brand.', status: 'Active' },
    { id: 'gamma', name: 'Brand Gamma', code: 'BR-003', description: 'Fictional brand.', status: 'Active' },
    { id: 'unbranded', name: 'Unbranded', code: 'BR-004', description: '', status: 'Active' },
    { id: 'demo-harvest', name: 'Demo Harvest', code: 'BR-005', description: 'Existing A07 demo brand.', status: 'Active' },
    { id: 'demo-care', name: 'Demo Care', code: 'BR-006', description: 'Existing A07 demo brand.', status: 'Active' },
  ],
  suppliers: [{ id: 'demo-grocery', name: 'Demo Grocery Supplies' }, { id: 'demo-household', name: 'Demo Household Supplies' }],
  units: [
    { id: 'pcs', name: 'Each', code: 'EA', description: '', status: 'Active', measurementType: 'Count', conversion: 'Single item' },
    { id: 'kg', name: 'Kilogram', code: 'KG', description: '', status: 'Active', measurementType: 'Weight', conversion: '1 kg = 1,000 g' },
    { id: 'L', name: 'Litre', code: 'L', description: '', status: 'Active', measurementType: 'Volume', conversion: '1 L = 1,000 mL' },
    { id: 'pack', name: 'Pack', code: 'PK', description: '', status: 'Active', measurementType: 'Packaging', conversion: 'Product-specific conversion' },
    { id: 'g', name: 'Gram', code: 'g', description: 'Existing A07 demo unit.', status: 'Active', measurementType: 'Weight', conversion: '' },
  ],
  products: [
    { id: 'coffee', name: 'Coffee Beans', sku: 'SKU-COF-001', categoryId: 'grocery', brandId: '', supplierId: '', baseUnitId: 'kg', packaging: 'Bag', status: 'Active', variants: variants('SKU-COF-001', [['250 g', '250G'], ['1 kg', '1KG']], 'DEMO-COF-') },
    { id: 'cleaner', name: 'Cleaning Liquid', sku: 'SKU-CLN-004', categoryId: 'household', brandId: 'demo-care', supplierId: 'demo-household', baseUnitId: 'L', packaging: 'Bottle', status: 'Active', variants: variants('SKU-CLN-004', [['1 L', '1L']], 'DEMO-CLN-') },
    { id: 'rice', name: 'Rice Bag', sku: 'SKU-RICE-025', categoryId: 'grocery', brandId: 'demo-harvest', supplierId: 'demo-grocery', baseUnitId: 'kg', packaging: 'Bag', status: 'Active', variants: variants('SKU-RICE-025', [['1 kg', '1KG'], ['5 kg', '5KG'], ['25 kg', '25KG']], 'DEMO-RICE-') },
    { id: 'snack', name: 'Snack Pack', sku: 'SKU-SNK-008', categoryId: 'snacks', brandId: 'demo-harvest', supplierId: 'demo-grocery', baseUnitId: 'g', packaging: 'Box', status: 'Active', variants: variants('SKU-SNK-008', [['100 g', '100G'], ['200 g', '200G']], 'DEMO-SNK-') },
    { id: 'oil', name: 'Cooking Oil', sku: 'SKU-OIL-002', categoryId: 'grocery', brandId: 'demo-harvest', supplierId: 'demo-grocery', baseUnitId: 'L', packaging: 'Bottle', status: 'Active', variants: variants('SKU-OIL-002', [['500 ml', '500ML'], ['1 L', '1L']], 'DEMO-OIL-') },
  ],
}
