const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
require.extensions['.ts']=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename)
const {invoicePaymentStatus,isPendingInvoice,collectionTotals}=require('../features/admin/facturacion/payment-status.ts')
const invoice={type:'Emitida',total:121,paid:0,status:'draft'}
test('a saved outgoing invoice is pending collection, including before its first payment',()=>{
 assert.equal(invoicePaymentStatus(invoice),'Pendiente de cobro')
 assert.equal(isPendingInvoice(invoice),true)
 assert.equal(invoicePaymentStatus({...invoice,status:'issued',paid:50}),'Pendiente de cobro')
 assert.equal(invoicePaymentStatus({...invoice,status:'issued',paid:121}),'Cobrada')
})
test('supplier invoices use payment wording and void invoices are excluded from pending',()=>{
 assert.equal(invoicePaymentStatus({...invoice,type:'Recibida'}),'Pendiente de pago')
 assert.equal(invoicePaymentStatus({...invoice,type:'Recibida',paid:121}),'Pagada')
 assert.equal(invoicePaymentStatus({...invoice,status:'void'}),'Anulada')
 assert.equal(isPendingInvoice({...invoice,status:'void'}),false)
 assert.equal(isPendingInvoice({...invoice,type:'Rectificativa'}),false)
})

test('collected and outstanding amounts are separate, including partial receipts',()=>{
 const invoices=[{...invoice,paid:121,status:'issued'},{...invoice,paid:50,status:'issued'},{...invoice,paid:0},{...invoice,paid:999,status:'void'},{...invoice,type:'Rectificativa'}]
 assert.deepEqual(collectionTotals(invoices),{collected:171,pending:192})
 assert.equal(collectionTotals(invoices).collected+collectionTotals(invoices).pending,363)
})
