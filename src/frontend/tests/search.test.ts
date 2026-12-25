import assert from 'node:assert/strict'
import test from 'node:test'
import { matchesSearch } from '../src/utils/search.ts'

test('search ignores upper case and spaces around the text', () => {
  assert.equal(matchesSearch(' RICE ', ['SKU-1', 'Red rice']), true)
  assert.equal(matchesSearch('milk', ['SKU-1', 'Red rice']), false)
})

test('an empty search matches every record', () => {
  assert.equal(matchesSearch('  ', ['SKU-1']), true)
})
