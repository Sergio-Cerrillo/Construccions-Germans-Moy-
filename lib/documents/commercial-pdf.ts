import { PDFDocument, StandardFonts, rgb, type PDFPage, type PDFFont } from 'pdf-lib'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

export const fiscalIdentity = {
  name: 'PROJECTES GERMANS MOYA SL', taxId: 'B75929604',
  address: 'POLIGONO IV, PARCELA 324', city: '07320 SANTA MARIA - I.BALEARES',
}
export type DocumentParty = { name: string; email?: string; phone?: string; taxId?: string; address?: string }
export type DocumentRow = { description: string; quantity: number; unit: string; price: number; discount: number; tax?: number; amount: number }
export type CommercialDocument = {
  label: string; reference: string; title: string; status?: string; recipientLabel?: string; recipient: DocumentParty
  metadata: { label: string; value: string }[]
  sections: { title: string; rows: DocumentRow[] }[]
  summary: { label: string; amount: number }[]; total: number; compactHeader?: boolean; notes?: string[]; showTaxColumn?: boolean
}
export const pdfMoney = (value: number) => new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
export function pdfDate(value?: string | null) {
  if (!value) return ''
  const date = new Date(`${value.slice(0, 10)}T12:00:00Z`)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' })
}
const clean = (value: string) => String(value).replace(/[\r\t]/g, ' ').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^\x20-\x7e\n\u00a0-\u00ff€]/gu, '-')
const ink = rgb(.15, .23, .18), muted = rgb(.38, .43, .39), accent = rgb(.48, .57, .28)
const pale = rgb(.955, .966, .945), line = rgb(.84, .87, .83), white = rgb(1, 1, 1)
const W = 595.28, H = 841.89, L = 46, R = W - L, WIDTH = R - L, BOTTOM = 80

/** Shared A4 layout for saved quotes and invoices; totals are supplied by their domain calculators. */
export async function renderCommercialPDF(document: CommercialDocument) {
  const pdf = await PDFDocument.create()
  pdf.setTitle(`${document.label} ${document.reference} · ${document.title}`)
  pdf.setAuthor(fiscalIdentity.name)
  pdf.setSubject(document.title)
  pdf.setCreator('Germans Moya · Documentos')
  const regular = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const display = await pdf.embedFont(StandardFonts.TimesRoman)
  const logo = await pdf.embedPng(await readFile(join(process.cwd(), 'public/images/logo-projectes.png')))
  let page!: PDFPage
  let y = 0
  const text = (value: string, x: number, baseline: number, size = 10, font: PDFFont = regular, color = ink) => {
    page.drawText(clean(value), { x, y: baseline, size, font, color })
  }
  const wrap = (value: string, width: number, size = 10, font = regular) => {
    const lines: string[] = []
    for (const paragraph of clean(value).split('\n')) {
      let current = ''
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        let rest = word
        while (font.widthOfTextAtSize(rest, size) > width) {
          if (current) { lines.push(current); current = '' }
          let split = 1
          while (split < rest.length && font.widthOfTextAtSize(rest.slice(0, split + 1), size) <= width) split++
          lines.push(rest.slice(0, split)); rest = rest.slice(split)
        }
        const next = current ? `${current} ${rest}` : rest
        if (font.widthOfTextAtSize(next, size) > width && current) { lines.push(current); current = rest } else current = next
      }
      lines.push(current)
    }
    return lines
  }
  const right = (value: string, x: number, baseline: number, size = 10, font = regular, color = ink) => text(value, x - font.widthOfTextAtSize(clean(value), size), baseline, size, font, color)
  const rule = (at: number, left = L, rightEdge = R) => page.drawLine({ start: { x: left, y: at }, end: { x: rightEdge, y: at }, thickness: .55, color: line })
  function newPage(first = false) {
    page = pdf.addPage([W, H])
    page.drawRectangle({ x: 0, y: H - 7, width: W, height: 7, color: ink })
    page.drawRectangle({ x: L, y: H - 7, width: 72, height: 7, color: accent })
    const scale = Math.min(112 / logo.width, 72 / logo.height)
    page.drawImage(logo, { x: L, y: 754, width: logo.width * scale, height: logo.height * scale })
    right(fiscalIdentity.name, R, 793, 10, bold)
    right(`NIF ${fiscalIdentity.taxId}`, R, 777, 9, regular, muted)
    right(fiscalIdentity.address, R, 762, 9, regular, muted)
    right(fiscalIdentity.city, R, 747, 9, regular, muted)
    rule(731)
    if (!first) {
      text(document.label, L, 706, 9, bold, muted)
      const codeLines = wrap(document.reference, 240, 12, bold)
      codeLines.forEach((part, i) => text(part, L, 684 - i * 15, 12, bold))
      const customerLines = wrap(document.recipient.name, 230, 10)
      customerLines.forEach((part, i) => right(part, R, 706 - i * 14, 10, regular, muted))
      y = Math.min(654 - (codeLines.length - 1) * 15, 680 - customerLines.length * 14)
    }
  }
  newPage(true)
  if(document.compactHeader){
    const leftWidth=250,contactX=R-225,contactTop=720
    text(document.label,L,712,10,bold,muted)
    if(document.status)right(document.status,L+leftWidth,712,8,bold,muted)
    let cursor=682
    for(const part of wrap(document.reference,leftWidth,21,display)){text(part,L,cursor,21,display);cursor-=26}
    cursor-=8
    for(const part of wrap(document.title,leftWidth,16,display)){text(part,L,cursor,16,display);cursor-=20}
    cursor-=4
    for(const item of document.metadata.filter(item=>item.value)){
      text(item.label.toLocaleUpperCase('es'),L,cursor,8,bold,muted);cursor-=15
      for(const part of wrap(item.value,leftWidth,10)){text(part,L,cursor,10);cursor-=14}
      cursor-=8
    }
    const names=wrap(document.recipient.name,193,11.5,bold)
    const contactDetails=[document.recipient.taxId&&`NIF ${document.recipient.taxId}`,document.recipient.address,[document.recipient.email,document.recipient.phone].filter(Boolean).join(' · ')].filter(Boolean).flatMap(value=>wrap(value!,193,9.5))
    const height=Math.max(88,40+names.length*16+contactDetails.length*14)
    page.drawRectangle({x:contactX,y:contactTop-height,width:225,height,color:pale})
    let contactY=contactTop-24
    for(const part of names){text(part,contactX+16,contactY,11.5,bold);contactY-=16}
    contactY-=4
    for(const part of contactDetails){text(part,contactX+16,contactY,9.5,regular,muted);contactY-=14}
    y=Math.min(cursor,contactTop-height)-22
  }else{
  text(document.label, L, 712, 10, bold, muted)
  if (document.status) {
    const label = clean(document.status)
    const pillWidth = bold.widthOfTextAtSize(label, 8.5) + 22
    page.drawRectangle({ x: R - pillWidth, y: 705, width: pillWidth, height: 20, color: pale })
    text(label, R - pillWidth + 11, 711, 8.5, bold, muted)
  }
  y = 678
  for (const part of wrap(document.reference, WIDTH, 29, display)) { text(part, L, y, 29, display); y -= 33 }
  y -= 7
  for (const part of wrap(document.title, WIDTH, 19, display)) { text(part, L, y, 19, display); y -= 23 }
  const nameLines = wrap(document.recipient.name, 260, 12, bold)
  const details = [document.recipient.taxId && `NIF ${document.recipient.taxId}`, document.recipient.address, [document.recipient.email, document.recipient.phone].filter(Boolean).join(' · ')].filter(Boolean).flatMap(value => wrap(value!, 260, 9.5))
  const metadata = document.metadata.filter(item => item.value).map(item => ({ ...item, lines: wrap(item.value, 173, 10) }))
  const recipientLabel=document.recipientLabel??'PREPARADO PARA'
  const contactHeight = (recipientLabel?38:20) + nameLines.length * 16 + details.length * 14
  const metadataHeight = 22 + metadata.reduce((sum, item) => sum + 18 + item.lines.length * 14, 0)
  const boxHeight = Math.max(contactHeight, metadataHeight, 88)
  page.drawRectangle({ x: L, y: y - boxHeight, width: WIDTH, height: boxHeight, color: pale })
  if(recipientLabel)text(recipientLabel, L + 16, y - 21, 8, bold, muted)
  let contactY = y - (recipientLabel?43:25)
  for (const part of nameLines) { text(part, L + 16, contactY, 12, bold); contactY -= 16 }
  contactY -= 3
  for (const part of details) { text(part, L + 16, contactY, 9.5, regular, muted); contactY -= 14 }
  let metadataY = y - 21
  for (const item of metadata) {
    text(item.label.toLocaleUpperCase('es'), R - 190, metadataY, 8, bold, muted)
    metadataY -= 15
    for (const part of item.lines) { text(part, R - 190, metadataY, 10); metadataY -= 14 }
    metadataY -= 4
  }
  y -= boxHeight + 20

  }

  const columns = document.showTaxColumn
    ? [{ label: 'CANT.', right: 273, width: 32 }, { label: 'UD.', right: 304, width: 24 }, { label: 'PRECIO (€)', right: 373, width: 62 }, { label: 'DTO.', right: 412, width: 32 }, { label: 'IVA', right: 452, width: 32 }, { label: 'IMPORTE (€)', right: R - 10, width: 80 }]
    : [{ label: 'CANT.', right: 278, width: 37 }, { label: 'UD.', right: 313, width: 28 }, { label: 'PRECIO (€)', right: 398, width: 78 }, { label: 'DTO.', right: 444, width: 38 }, { label: 'IMPORTE (€)', right: R - 10, width: 87 }]
  const tableHeader = () => {
    page.drawRectangle({ x: L, y: y - 28, width: WIDTH, height: 28, color: ink })
    text('DESCRIPCIÓN', L + 10, y - 18, 8, bold, white)
    for (const col of columns) right(col.label, col.right, y - 18, 7.5, bold, white)
    y -= 41
  }
  const sectionHeading = (title: string, continued = false) => {
    const heading = wrap(`${title}${continued ? ' (continuación)' : ''}`, WIDTH-24, 11.5, bold)
    const height=heading.length*15+12
    if(y-height-65<BOTTOM)newPage()
    page.drawRectangle({x:L,y:y-height,width:WIDTH,height,color:pale})
    page.drawRectangle({x:L,y:y-height,width:3,height,color:accent})
    heading.forEach((part,index)=>text(part,L+10,y-18-index*15,11.5,bold))
    y-=height
    tableHeader()
  }
  for (const section of document.sections) {
    if (!section.rows.length) continue
    sectionHeading(section.title)
    for (const row of section.rows) {
      const description = wrap(row.description, 178, 10)
      const values = [new Intl.NumberFormat('es-ES', { maximumFractionDigits: 4 }).format(row.quantity), row.unit, pdfMoney(row.price), `${row.discount}%`, ...(document.showTaxColumn ? [`${row.tax ?? 0}%`] : []), pdfMoney(row.amount)]
      const cells = values.map((value, i) => {
        const font = i === values.length - 1 ? bold : regular
        let size = 9.5
        while (size > 8 && font.widthOfTextAtSize(clean(value), size) > columns[i].width) size -= .25
        return { lines: wrap(value, columns[i].width, size, font), size, font }
      })
      const lineCount = Math.max(description.length, ...cells.map(cell => cell.lines.length))
      let offset = 0
      while (offset < lineCount) {
        if (y - 30 < BOTTOM) { newPage(); sectionHeading(section.title, true) }
        const available = Math.max(1, Math.floor((y - BOTTOM - 16) / 14))
        const count = Math.min(lineCount - offset, available)
        description.slice(offset, offset + count).forEach((part, i) => text(part, L + 10, y - i * 14, 10))
        cells.forEach((cell, index) => cell.lines.slice(offset, offset + count).forEach((part, i) => right(part, columns[index].right, y - i * 14, cell.size, cell.font)))
        y -= count * 14 + 12
        rule(y + 12)
        offset += count
      }
    }
    y -= 8
  }
  if (!document.sections.some(section => section.rows.length)) {
    if (y - 40 < BOTTOM) newPage()
    text('Sin partidas guardadas.', L, y, 10, regular, muted); y -= 40
  }
  const summaryRows=document.summary.map(item=>{
    const value=`${pdfMoney(item.amount)} €`
    const labels=wrap(item.label,225,9.5)
    const stacked=labels.length>1||regular.widthOfTextAtSize(clean(item.label),9.5)+regular.widthOfTextAtSize(clean(value),10)+12>225
    return {...item,value,labels,stacked,height:stacked?labels.length*14+24:21}
  })
  const summaryHeight = 75 + summaryRows.reduce((sum,row)=>sum+row.height,0)
  if (y - summaryHeight < BOTTOM) newPage()
  const summaryX = R - 257, summaryTop = y + 8
  page.drawRectangle({ x: summaryX, y: summaryTop - summaryHeight, width: 257, height: summaryHeight, color: pale })
  let summaryY = summaryTop - 24
  for (const item of summaryRows) {
    item.labels.forEach((part,index)=>text(part,summaryX+16,summaryY-index*14,9.5,regular,muted))
    right(item.value,R-16,summaryY-(item.stacked?item.labels.length*14:0),10)
    summaryY-=item.height
  }
  rule(summaryY + 8, summaryX + 16, R - 16)
  text('TOTAL', summaryX + 16, summaryY - 10, 8.5, bold, muted)
  const total = `${pdfMoney(document.total)} €`
  let totalSize = 23
  while (bold.widthOfTextAtSize(clean(total), totalSize) > 225 && totalSize > 12) totalSize -= .5
  right(total, R - 16, summaryY - 36, totalSize, bold)
  const sideNotes=(document.notes||[]).filter(Boolean).flatMap(note=>wrap(note,215,9.5))
  const notesAlongside=sideNotes.length>0&&sideNotes.length*14+32<=summaryHeight
  if(notesAlongside){
    text('OBSERVACIONES',L,summaryTop-5,8,bold,muted)
    sideNotes.forEach((part,index)=>text(part,L,summaryTop-25-index*14,9.5,regular,muted))
  }
  y = summaryTop - summaryHeight - 28
  if (!notesAlongside && document.notes?.some(Boolean)) {
    if (y - 48 < BOTTOM) newPage()
    text('OBSERVACIONES', L, y, 8, bold, muted); y -= 20
    for (const note of document.notes.filter(Boolean)) {
      for (const part of wrap(note, WIDTH, 9.5)) {
        if (y - 15 < BOTTOM) newPage()
        text(part, L, y, 9.5, regular, muted); y -= 14
      }
      y -= 8
    }
  }
  const pages = pdf.getPages()
  pages.forEach((current, index) => {
    page = current
    rule(52)
    text('CONSTRUCCIONS GERMANS MOYA', L, 36, 8, bold, muted)
    text(`${fiscalIdentity.taxId} · Santa Maria del Camí`, L, 23, 8, regular, muted)
    right(`${index + 1} / ${pages.length}`, R, 31, 8.5, regular, muted)
  })
  return pdf.save()
}
