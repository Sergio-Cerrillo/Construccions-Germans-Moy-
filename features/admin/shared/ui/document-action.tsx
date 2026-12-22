"use client"
import type { LucideIcon } from 'lucide-react'
type Props={label:string;icon:LucideIcon;href?:string;onClick?:()=>void;emphasis?:boolean;ariaLabel?:string;disabled?:boolean}
/** Document lists share one control geometry, with emphasis reserved for the next workflow step. */
export function DocumentAction({label,icon:Icon,href,onClick,emphasis=false,ariaLabel,disabled=false}:Props){
 const className=`document-action${emphasis?' document-action-emphasis':''}`
 const content=<><Icon size={17} strokeWidth={1.8} aria-hidden="true"/><span>{label}</span></>
 return href?<a className={className} href={href} aria-label={ariaLabel}>{content}</a>:<button type="button" className={className} onClick={onClick} aria-label={ariaLabel} disabled={disabled}>{content}</button>
}
