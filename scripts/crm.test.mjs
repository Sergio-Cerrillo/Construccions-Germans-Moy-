import test from "node:test"
import assert from "node:assert/strict"
import { pipeline } from "../features/admin/crm/pipeline.ts"

const client = { id: "c1", name: "Marta", status: "Ganada" }
const quote = (id, status = "Aceptado") => ({ id, leadId: "c1", title: id, status })
const job = (status) => ({ id: "o1", quoteId: "p1", leadId: "c1", title: "Cocina", status })

test("two quotes share a client while keeping independent phases", () => {
  const rows = pipeline([client], [quote("p1"), quote("p2", "Borrador")], [job("En curso")])
  assert.equal(rows.length, 2)
  assert.ok(rows.every(row => row.client.id === "c1"))
  assert.equal(rows[0].phase, "Obras activas")
  assert.equal(rows[1].phase, "Presupuestos")
})
test("planning stays pending, execution moves to active, delivery moves to finished", () => {
  for (const [status, expected] of [["Planificación", "Trabajos pendientes"], ["En curso", "Obras activas"], ["Entregada", "Finalizadas"]]) {
    const rows = pipeline([client], [quote("p1")], [job(status)])
    assert.equal(rows.length, 1)
    assert.equal(rows[0].phase, expected)
  }
})
test("accepted quote without a job is pending", () => {
  assert.equal(pipeline([client], [quote("p1")], [])[0].phase, "Trabajos pendientes")
})
test("new and visit requests appear before a quote exists", () => {
  for (const [status, phase] of [["Nueva", "Solicitudes"], ["Visita", "Visitas"]]) {
    assert.equal(pipeline([{ ...client, status }], [], [])[0].phase, phase)
  }
})
test("a job remains visible if its quote is missing", () => {
  const rows = pipeline([client], [], [job("Entregada")])
  assert.equal(rows.length, 1)
  assert.equal(rows[0].phase, "Finalizadas")
})
test("same client name never merges different client IDs", () => {
  const rows = pipeline([client, { ...client, id: "c2" }], [quote("p1")], [])
  assert.deepEqual(rows.map(row => row.client.id), ["c1", "c2"])
})

test('multiple own budgets and external documents belong to a single engagement and job', () => {
 const e={id:'e1',leadId:'c1',title:'Reforma completa',date:'2026-11-24'}
 const qs=[{...quote('p1'),engagementId:'e1'},{...quote('p2'),engagementId:'e1'}]
 const rows=pipeline([client],qs,[{...job('En curso'),engagementId:'e1'}],[e])
 assert.equal(rows.length,1)
 assert.equal(rows[0].quotes.length,2)
 assert.equal(rows[0].title,'Reforma completa')
 assert.equal(rows[0].phase,'Obras activas')
})
test('an engagement with only external reference documents stays visible before own budgets', () => {
 const rows=pipeline([client],[],[],[{id:'e1',leadId:'c1',title:'Proyecto del aparejador'}])
 assert.equal(rows.length,1)
 assert.equal(rows[0].phase,'Presupuestos')
 assert.equal(rows[0].quotes.length,0)
})
