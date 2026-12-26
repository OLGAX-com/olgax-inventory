import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { warehouseService as api } from '../src/services/api/warehouseService.ts'
import {
  classifyProductDepartmentAndZone,
  getProductNameCatalogSuggestions,
  identifyProduct,
  inferCountryFromBarcode,
  parseScannedPayload,
  pickAvailableShelfForZone,
  resolveScannedProductByName,
  resolveScannedProductMetadata,
  suggestSkuFromBarcode,
} from '../src/modules/warehouse-staff/data/stockLookup.ts'
import type { WarehouseProduct } from '../src/modules/warehouse-staff/types/warehouseStaffTypes.ts'

test('Staff scanning rejects unknown, partial and ambiguous identifiers without selecting the first row', () => {
  const first = { sku: 'A-1', barcode: '0001', name: 'First' } as WarehouseProduct
  const next = { sku: 'A-10', barcode: '0002', name: 'Next' } as WarehouseProduct
  const items = [first, next]
  assert.equal(identifyProduct(items, ' a-10 '), next)
  assert.equal(identifyProduct(items, '0001'), first)
  for (const invalid of ['', '  ', 'First', 'A-', '1', '000', 'unknown'])
    assert.equal(identifyProduct(items, invalid), undefined)
  assert.equal(identifyProduct([...items, { ...next, barcode: first.barcode }], '0001'), undefined)
  assert.equal(identifyProduct([], 'A-1'), undefined)
})

test('Staff sends the actual barcode and total picked quantity through the shared warehouse service', async (t) => {
  const token = randomUUID()
  const calls: [string, unknown][] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer ' + token)
    assert.equal(init.method, 'POST')
    calls.push([
      url.replace('/api/warehouse/picking-tasks/P%2F1/', ''),
      init.body ? JSON.parse(String(init.body)) : null,
    ])
    return new Response(null, { status: 204 })
  })
  await api.startPickingTask(token, 'P/1')
  await api.confirmPickedQty(token, 'P/1', 3, '0045')
  await api.reportPickingDiscrepancy(token, 'P/1', 'Missing item')
  await api.startPackingTask(token, 'P/1')
  await api.completePackingTask(token, 'P/1')
  assert.deepEqual(calls, [
    ['start', null],
    ['confirm-qty', { pickedQty: 3, barcode: '0045' }],
    ['discrepancy', { note: 'Missing item' }],
    ['start-packing', null],
    ['complete-packing', null],
  ])
})

test('Manager assignment is keyed to username and the existing manager confirmation remains compatible', async (t) => {
  const bodies: unknown[] = []
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)))
    return new Response(null, { status: 204 })
  })
  await api.assignPickingStaff(randomUUID(), 'T', '@operator')
  await api.confirmPickedQty(randomUUID(), 'T', 2)
  assert.deepEqual(bodies, [{ staffName: '@operator' }, { pickedQty: 2 }])
})

test('Staff scanner parses plain barcodes and QR JSON payloads and submits new inventory items', async (t) => {
  assert.deepEqual(parseScannedPayload(' 4790123456999 '), {
    lookupCode: '4790123456999',
    barcode: '4790123456999',
  })
  assert.deepEqual(
    parseScannedPayload(
      '{"barcode":"8901234567890","sku":"sku-n1","name":"Ceylon Green Tea","zoneCode":"zone-g","stockQty":15}',
    ),
    {
      lookupCode: '8901234567890',
      barcode: '8901234567890',
      sku: 'SKU-N1',
      name: 'Ceylon Green Tea',
      category: undefined,
      supplier: undefined,
      zoneCode: 'ZONE-G',
      stockQty: 15,
      batchNumber: undefined,
      expiryDate: undefined,
      unitPriceLkr: undefined,
    },
  )
  assert.equal(suggestSkuFromBarcode('4790123456999'), 'SKU-456999')

  const token = randomUUID()
  let recordedUrl = ''
  let recordedBody: unknown = null
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer ' + token)
    assert.equal(init.method, 'POST')
    recordedUrl = url
    recordedBody = JSON.parse(String(init.body))
    return new Response(
      JSON.stringify({
        id: randomUUID(),
        sku: 'SKU-456999',
        barcode: '4790123456999',
        name: 'Ceylon Biscuits',
      }),
      { status: 201 },
    )
  })
  const created = await api.addScannedProduct(token, {
    sku: 'SKU-456999',
    barcode: '4790123456999',
    name: 'Ceylon Biscuits',
    zoneCode: 'ZONE-C',
    stockQty: 24,
  })
  assert.equal(recordedUrl, '/api/warehouse/inventory/scan-add')
  assert.deepEqual(recordedBody, {
    sku: 'SKU-456999',
    barcode: '4790123456999',
    name: 'Ceylon Biscuits',
    zoneCode: 'ZONE-C',
    stockQty: 24,
  })
  assert.equal(created.sku, 'SKU-456999')
})

test('Staff barcode resolver infers brand, country, department, zone, and available bin automatically', () => {
  const meta = resolveScannedProductMetadata(
    '{"barcode":"4790999111222","name":"Highland Kalkiri Flavoured Milk 180ml","unitPriceLkr":190}',
  )
  assert.equal(meta.brandName, 'Highland')
  assert.equal(meta.manufacturer, 'Milco (Pvt) Ltd')
  assert.equal(meta.countryOfRegistration, 'Sri Lanka')
  assert.equal(meta.netWeight, '180ml')
  assert.equal(meta.department, 'Vegetable & Fresh Foods')
  assert.equal(meta.zoneCode, 'ZONE-D')

  assert.equal(inferCountryFromBarcode('8901234567890'), 'India')
  assert.deepEqual(classifyProductDepartmentAndZone('Ocean Fresh Sailfish Frozen 500g'), {
    department: 'Meat & Seafood',
    zoneCode: 'ZONE-E',
    category: 'Frozen Products',
  })

  const shelfPick = pickAvailableShelfForZone(
    [
      { locationCode: 'D-R02-S01', zoneCode: 'ZONE-D', bin: 'Bin D01', status: 'Occupied' },
      { locationCode: 'D-R04-S03', zoneCode: 'ZONE-D', bin: 'Bin D03', status: 'Available' },
    ],
    'ZONE-D',
  )
  assert.equal(shelfPick.locationCode, 'D-R04-S03')
  assert.equal(shelfPick.autoSelected, true)
})

test('Product name suggestions and lookup resolve existing inventory, presets, and custom items for intake popup', () => {
  const sampleInventory = [
    {
      sku: 'SKU-R25',
      barcode: '4790123456796',
      name: 'Keeri Samba Rice 5kg',
      category: 'Grocery & Dry Products',
      zoneCode: 'ZONE-C',
      stock: 42,
    } as WarehouseProduct,
  ]

  const suggestions = getProductNameCatalogSuggestions(sampleInventory, 'Milk')
  assert.ok(
    suggestions.some(
      (item) => item.name === 'Highland Kalkiri Flavoured Milk 180ml' && item.source === 'catalog',
    ),
  )

  const existing = resolveScannedProductByName('keeri samba', sampleInventory)
  assert.equal(existing.isExisting, true)
  assert.equal(existing.matched?.sku, 'SKU-R25')
  assert.equal(existing.payload, '4790123456796')

  const custom = resolveScannedProductByName('Ceylon Cinnamon Powder 250g', sampleInventory)
  assert.equal(custom.isExisting, false)
  const customMeta = resolveScannedProductMetadata(custom.payload)
  assert.equal(customMeta.name, 'Ceylon Cinnamon Powder 250g')
  assert.equal(customMeta.netWeight, '250g')
  assert.equal(customMeta.countryOfRegistration, 'Sri Lanka')
  assert.equal(customMeta.zoneCode, 'ZONE-C')
  assert.ok(customMeta.barcode.startsWith('479'))
  assert.ok(customMeta.sku.startsWith('SKU-'))
})
