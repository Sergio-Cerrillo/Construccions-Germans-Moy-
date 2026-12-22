import test from 'node:test'
import assert from 'node:assert/strict'
import { dateES } from '../features/admin/shared/state/model.ts'

test('missing or invalid database dates never crash the interface', () => {
  for (const value of ['', ' ', null, undefined, 'invalid-date']) assert.equal(dateES(value), 'Sin fecha')
})
test('date-only fields retain the day and timestamps use Madrid time', () => {
  assert.equal(dateES('2026-11-23'), '23/11/2026')
  assert.equal(dateES('2026-11-23T23:30:00Z'), '24/11/2026')
})
