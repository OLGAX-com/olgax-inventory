import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { test } from 'node:test'

const modules = new URL('../src/modules/', import.meta.url)
const roles = [
  'admin',
  'branch',
  'branch-staff',
  'purchasing',
  'warehouse',
  'warehouse-staff',
  'supplier',
]
const folders = ['components', 'pages', 'services', 'types', 'styles', 'data', 'assets', 'tests']

test('all seven frontend roles have a public entry and standard responsibility folders', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
  for (const role of roles) {
    assert.ok(statSync(new URL(`${role}/index.ts`, modules)).isFile(), `${role}: missing index.ts`)
    for (const folder of folders) {
      assert.ok(
        statSync(new URL(`${role}/${folder}/`, modules)).isDirectory(),
        `${role}: missing ${folder}`,
      )
    }
    assert.ok(
      app.includes(`'./modules/${role}'`),
      `${role}: App must import the public entry point`,
    )
  }
  for (const legacy of ['branchStaff', 'warehouseStaff']) {
    const legacyPath = new URL(`${legacy}/`, modules)
    const containsFiles = (directory: URL): boolean =>
      readdirSync(directory, { withFileTypes: true }).some(
        (entry) =>
          entry.isFile() ||
          (entry.isDirectory() && containsFiles(new URL(`${entry.name}/`, directory))),
      )
    assert.ok(
      !existsSync(legacyPath) || !containsFiles(legacyPath),
      `Legacy directory ${legacy} must not contain a second implementation`,
    )
  }
})

test('backend keeps shared domains and migrations in their established locations', () => {
  const api = new URL('../../backend/Aurevix.Api/', import.meta.url)
  for (const folder of [
    'Auth/Controllers',
    'Auth/Contracts',
    'Auth/Models',
    'Auth/Services',
    'Data/Migrations',
    'Modules/Admin/Controllers',
    'Modules/Branch/Controllers',
    'Modules/Branch/Models',
    'Modules/Purchasing/Orders/Controllers',
    'Modules/Warehouse/Kpi/Controllers',
    'Modules/Supplier',
  ]) {
    assert.ok(
      statSync(new URL(`${folder}/`, api)).isDirectory(),
      `Missing backend folder: ${folder}`,
    )
  }
  assert.ok(
    statSync(new URL('Modules/Supplier/README.md', api)).isFile(),
    'Supplier backend availability should be documented',
  )
})
