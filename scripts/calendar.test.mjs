import test from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'
import {readFileSync} from 'node:fs'
const m={exports:{}}
new Function('exports',ts.transpileModule(readFileSync('features/admin/agenda/calendar.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(m.exports)
const {periodDays,eventsOnDay,localDateTime}=m.exports
process.env.TZ='Europe/Madrid'
test('weeks start on Monday and months have the correct number of days',()=>{
 assert.deepEqual(periodDays('2026-11-24','Semana'),['2026-11-23','2026-11-24','2026-11-25','2026-11-26','2026-11-27','2026-11-28','2026-11-29'])
 assert.equal(periodDays('2028-02-15','Mes').length,29)
 assert.equal(periodDays('2026-12-31','Semana').at(-1),'2027-01-03')
})
test('events use local dates and exclude the day of a midnight exclusive end',()=>{
 const event={id:'e',start:'2026-11-24T23:30:00Z',end:'2026-11-25T23:00:00Z'}
 assert.equal(eventsOnDay([event],'2026-11-24').length,0)
 assert.equal(eventsOnDay([event],'2026-11-25').length,1)
 assert.equal(eventsOnDay([event],'2026-11-26').length,0)
 assert.equal(localDateTime('2026-11-24T23:30:00Z'),'2026-11-25T00:30')
})
test('events remain chronological across daylight saving changes',()=>{
 const events=[{id:'later',start:'2026-03-29T02:00:00Z',end:'2026-03-29T03:00:00Z'},{id:'earlier',start:'2026-03-29T00:00:00Z',end:'2026-03-29T01:00:00Z'}]
 assert.deepEqual(eventsOnDay(events,'2026-03-29').map(e=>e.id),['earlier','later'])
})
