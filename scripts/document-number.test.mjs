import test from 'node:test'
import assert from 'node:assert/strict'
import { documentNumber, editableDocumentNumber, requireDocumentNumber } from '../features/admin/shared/utils/document-number.ts'
const uuid = '00000000-0000-0000-0000-000000000001'
test('UUID and generated references are hidden, without substituting made-up numbers', () => {
  for (const value of [uuid, `PRE-${uuid}`, `BOR-${uuid}`, null, '']) {
    assert.equal(documentNumber(value), 'Sin número')
    assert.equal(editableDocumentNumber(value), '')
  }
})
test('manual alphanumeric document references preserve their format', () => {
  assert.equal(documentNumber(' 2026/F-001 '), '2026/F-001')
  assert.equal(requireDocumentNumber(' PRE-2026/001 '), 'PRE-2026/001')
})
test('blank, oversized and UUID references are rejected', () => {
  for (const value of ['', ' ', undefined, 'x'.repeat(51), uuid, `BOR-${uuid}`]) assert.throws(() => requireDocumentNumber(value))
})
