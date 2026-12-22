import type { Quote, Line } from './types'
export type QuoteSection = {id:string;title:string;lines:Line[]}
export function quoteSections(q:Quote):QuoteSection[] {
 const groups=new Map<string,QuoteSection>((q.sections||[]).map(s=>[s.id,{...s,lines:[]}]))
 q.lines.forEach(line=>{const id=line.chapter||'general';if(!groups.has(id))groups.set(id,{id,title:line.chapter||'Trabajos previstos',lines:[]});groups.get(id)!.lines.push(line)})
 return Array.from(groups.values())
}
export function normalizeQuoteSections(q:Quote):Quote {
 const groups=quoteSections(q)
 return {...q,sections:groups.map(({id,title})=>({id,title}))}
}
