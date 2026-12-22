import test from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'
import { readFileSync } from 'node:fs'
const mod = { exports: {} }
new Function('exports', ts.transpileModule(readFileSync('features/admin/presupuestos/visibility.ts','utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(mod.exports)
const {isActiveQuote} = mod.exports
const quote = {id:'q1',engagementId:'e1',status:'Borrador'}
test('active list includes drafts, sent and accepted quotes, excluding rejected and expired',()=>{
 for(const status of ['Borrador','Enviado','Aceptado'])assert.equal(isActiveQuote({...quote,status},[]),true)
 for(const status of ['Rechazado','Caducado'])assert.equal(isActiveQuote({...quote,status},[]),false)
})
test('delivered works hide only the linked quote or quotes of the same engagement',()=>{
 assert.equal(isActiveQuote(quote,[{quoteId:'q1',status:'Entregada'}]),false)
 assert.equal(isActiveQuote(quote,[{quoteId:'q2',engagementId:'e1',status:'Entregada'}]),false)
 assert.equal(isActiveQuote(quote,[{quoteId:'q2',engagementId:'e2',status:'Entregada'}]),true)
 assert.equal(isActiveQuote(quote,[{quoteId:'q1',status:'En curso'}]),true)
 assert.equal(isActiveQuote({...quote,engagementId:undefined},[{quoteId:'q2',status:'Entregada'}]),true)
})
