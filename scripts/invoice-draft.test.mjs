import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
const mod = { exports: {} }
new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync('features/admin/facturacion/draft.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }}).outputText)(() => { throw Error('unexpected runtime import') }, mod, mod.exports)
const { draftFromJob, draftFromQuote, invoiceDraftTotals } = mod.exports
const job = { id: 'j1', title: 'Cocina', budget: 999 }
const quote = { discount: 5, tax: 21, lines: [{ title: 'Puertas', qty: 3, unit: 'ud', price: 100, discount: 20 }] }
test('invoice independently copies rows, units and both discounts from quote', () => {
  const draft = draftFromJob(job, quote, '2026-11-23')
  draft.lines[0].price = 200
  assert.equal(quote.lines[0].price, 100)
  assert.equal(draft.lines[0].discount, 20)
  assert.equal(draft.discount, 5)
  assert.equal(draft.lines[0].unit, 'ud')
})
test('mixed tax rates and discounts produce correct totals', () => {
  assert.deepEqual(invoiceDraftTotals({ discount: 10, lines: [{ qty: 2, price: 100, discount: 20, tax: 21 }, { qty: 1, price: 100, discount: 0, tax: 10 }] }), { subtotal: 260, base: 234, tax: 39.24, total: 273.24 })
})
test('without a quote, creates an editable line from the job budget', () => {
  assert.equal(draftFromJob(job, undefined, '2026-11-23').lines[0].price, 999)
})

test('a quote can become an independent invoice without a work and without mutating source lines',()=>{
 const source={...quote,id:'q1',leadId:'c1',title:'Cocina'}
 const draft=draftFromQuote(source,'2026-11-24')
 assert.equal(draft.jobId,'')
 assert.equal(draft.leadId,'c1')
 assert.equal(draft.quoteId,'q1')
 assert.equal(draft.discount,5)
 draft.lines[0].price=200
 assert.equal(source.lines[0].price,100)
})
test('direct client and supplier drafts do not require a quote or a work',()=>{
 const direct=draftFromQuote(undefined,'2026-11-24','c1')
 assert.equal(direct.leadId,'c1')
 assert.equal(direct.jobId,'')
 assert.equal(direct.lines.length,1)
 assert.equal(draftFromQuote(undefined,'2026-11-24','','incoming').kind,'incoming')
})
