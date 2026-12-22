import test from 'node:test'
import assert from 'node:assert/strict'
import { quoteTotals } from '../features/admin/shared/state/model.ts'
// Use the same TS extension support as the project's model tests.
import fs from 'node:fs'
import ts from 'typescript'
const mod = { exports: {} }
new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync('features/admin/facturacion/defaults.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS }}).outputText)(() => ({ quoteTotals }), mod, mod.exports)
const { invoiceDefaults } = mod.exports
const quote = { tax: 10, discount: 5, lines: [{ qty: 3, price: 100, cost: 40, discount: 20 }] }
test('line discount precedes general discount; costs remain unchanged', () => {
  assert.deepEqual(quoteTotals(quote), { subtotal: 240, cost: 120, base: 228, tax: 22.8, total: 250.8 })
})
test('invoice inherits discounted base, project title and actual tax', () => {
  assert.deepEqual(invoiceDefaults({ title: 'Cocina', budget: 999 }, quote), { description: 'Cocina', base: 228, tax: 10 })
})
test('without a quote uses job budget; old lines have no discount by default', () => {
  assert.deepEqual(invoiceDefaults({ title: 'Baño', budget: 550 }, undefined), { description: 'Baño', base: 550, tax: 21 })
  assert.equal(quoteTotals({ ...quote, discount: 0, lines: [{ qty: 2, price: 100, cost: 10 }] }).base, 200)
})
