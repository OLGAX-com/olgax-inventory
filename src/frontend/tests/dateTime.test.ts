import assert from 'node:assert/strict'
import test from 'node:test'
import { formatLocalDateTime, preserveUnchangedDateTimeUtc } from '../src/utils/dateTime.ts'

test('offer expiry formatting uses the selected local zone and includes time-zone context', () => {
  const utc = formatLocalDateTime('2026-12-19T18:30:00.000Z', 'UTC')
  const colombo = formatLocalDateTime('2026-12-19T18:30:00.000Z', 'Asia/Colombo')
  assert.equal(utc, '19 Dec 2026, 18:30 UTC')
  assert.equal(colombo, '20 Dec 2026, 00:00 GMT+5:30')
})

test('timestamps close to midnight render the same instant on the correct local calendar day', () => {
  assert.equal(
    formatLocalDateTime('2026-12-31T18:29:00.000Z', 'Asia/Colombo'),
    '31 Dec 2026, 23:59 GMT+5:30',
  )
  assert.equal(
    formatLocalDateTime('2026-12-31T18:30:00.000Z', 'Asia/Colombo'),
    '01 Jan 2027, 00:00 GMT+5:30',
  )
  assert.equal(formatLocalDateTime('2027-01-01T00:00:00.000Z', 'UTC'), '01 Jan 2027, 00:00 UTC')
})

test('editing unrelated offer fields preserves the exact original expiry timestamp', () => {
  const original = '2027-01-01T00:00:00.1234567+00:00'
  assert.equal(
    preserveUnchangedDateTimeUtc(original, '2027-01-01T05:30', '2027-01-01T05:30'),
    original,
  )
  assert.equal(preserveUnchangedDateTimeUtc(original, '2027-01-01T05:30', ''), null)
})
