import type { CalendarEvent } from './types'
export function localDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`
}
export function localDateTime(value:string) {
  const date=new Date(value)
  return `${localDate(date)}T${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`
}
export function periodDays(anchor:string,view:'Semana'|'Mes') {
  const start=new Date(`${anchor}T12:00:00`)
  if(view==='Semana')start.setDate(start.getDate()-((start.getDay()+6)%7));else start.setDate(1)
  const count=view==='Semana'?7:new Date(start.getFullYear(),start.getMonth()+1,0).getDate()
  return Array.from({length:count},(_,i)=>{const d=new Date(start);d.setDate(start.getDate()+i);return localDate(d)})
}
export function eventsOnDay(events:CalendarEvent[],date:string) {
  const start=new Date(`${date}T00:00:00`),end=new Date(start);end.setDate(end.getDate()+1)
  return events.filter(e=>new Date(e.start)<end&&new Date(e.end)>start).sort((a,b)=>a.start.localeCompare(b.start))
}
