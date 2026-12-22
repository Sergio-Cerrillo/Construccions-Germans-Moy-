import test from 'node:test'
import assert from 'node:assert/strict'
import { CRM_CACHE_TTL, staleResources, resourcesForModule, resourcesForCommand, resourcesForLocation } from '../features/admin/shared/state/crm-resources.ts'
test('repeated navigation uses fresh memory slices; forced refresh bypasses cache',()=>{
 const at=10000
 assert.deepEqual(staleResources(['quotes','quotes'],{quotes:at},at+CRM_CACHE_TTL-1),[])
 assert.deepEqual(staleResources(['quotes'],{quotes:at},at+CRM_CACHE_TTL),['quotes'])
 assert.deepEqual(staleResources(['quotes'],{quotes:at},at+1,true),['quotes'])
})
test('saving one record only invalidates its affected resources',()=>{
 assert.deepEqual(resourcesForCommand({type:'quote.save'}),['quotes','clients'])
 assert.deepEqual(resourcesForCommand({type:'quote.delete'}),['quotes'])
 assert.deepEqual(resourcesForCommand({type:'job.delete'}),['jobs','events','invoices'])
 assert.deepEqual(resourcesForCommand({type:'lead.delete'}),['clients','engagements','events'])
 assert.deepEqual(resourcesForCommand({type:'invoice.save'}),['invoices','clients'])
 assert.deepEqual(resourcesForCommand({type:'job.progress'}),['jobs'])
})
test('client profiles load their invoices and calendar; staff and settings do not download CRM records',()=>{
 assert.ok(resourcesForModule('CRM y clientes').includes('invoices'))
 assert.ok(resourcesForModule('CRM y clientes').includes('events'))
 assert.deepEqual(resourcesForModule('Agenda'),['clients','jobs','events'])
 assert.deepEqual(resourcesForModule('Personal'),[])
 assert.deepEqual(resourcesForLocation('ajustes'),[])
})
test('cold navigation only fetches resources not already cached',()=>{
 assert.deepEqual(staleResources(['clients','quotes','jobs','invoices'],{clients:10000,quotes:10000,jobs:10000},11000),['invoices'])
})
