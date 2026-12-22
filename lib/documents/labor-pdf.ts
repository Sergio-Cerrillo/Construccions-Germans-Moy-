import { PDFDocument, StandardFonts, rgb, type PDFPage } from 'pdf-lib';
import { fiscalIdentity } from './commercial-pdf';
export type LaborTable = {
    title: string;
    headings: string[];
    rows: string[][];
};
const clean = (v: string) => String(v).replace(/[–—−]/g, '-').replace(/[^\x20-\x7e\n\u00a0-\u00ff€]/gu, '?');
export async function makeLaborPDF(period: string, sections: LaborTable[]) {
    const pdf = await PDFDocument.create(), font = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    pdf.setTitle(`Registro laboral · ${period}`);
    pdf.setAuthor(fiscalIdentity.name);
    let page!: PDFPage, y = 0;
    const width = 750, margin = 40, color = rgb(.14, .29, .22);
    function newPage() { page = pdf.addPage([842, 595]); page.drawText(fiscalIdentity.name, { x: margin, y: 558, size: 14, font: bold, color }); page.drawText(`${fiscalIdentity.taxId} · Registro laboral · ${clean(period)}`, { x: margin, y: 538, size: 10, font }); y = 508; }
    function wrap(value: string, max: number, size: number) {
        const out: string[] = [];
        for (const paragraph of clean(value).split('\n')) {
            let line = '';
            for (let word of paragraph.split(/\s+/).filter(Boolean)) {
                if (line && font.widthOfTextAtSize(`${line} ${word}`, size) > max) { out.push(line); line = ''; }
                while (font.widthOfTextAtSize(word, size) > max) {
                    let cut = 1;
                    while (cut < word.length && font.widthOfTextAtSize(word.slice(0, cut + 1), size) <= max) cut++;
                    out.push(word.slice(0, cut)); word = word.slice(cut);
                }
                line = line ? `${line} ${word}` : word;
            }
            out.push(line);
        }
        return out;
    }
    newPage();
    for (const section of sections) {
        if (y < 110)
            newPage();
        page.drawText(clean(section.title), { x: margin, y, size: 13, font: bold, color });
        y -= 25;
        const col = width / section.headings.length;
        function header() { page.drawRectangle({ x: margin - 4, y: y - 6, width: width + 8, height: 23, color: rgb(.91, .95, .92) }); section.headings.forEach((h, i) => page.drawText(clean(h), { x: margin + i * col, y, size: 9, font: bold, color })); y -= 24; }
        header();
        for (const row of section.rows) {
            const lines = row.map(v => wrap(v, col - 12, 9));
            let remaining = Math.max(1, ...lines.map(l => l.length)), offset = 0;
            while (remaining > 0) {
                let fit = Math.floor((y - 55) / 12);
                if (fit < 1) {
                    newPage();
                    header();
                    fit = Math.floor((y - 55) / 12);
                }
                const count = Math.min(fit, remaining);
                for (let c = 0; c < row.length; c++)
                    for (let n = 0; n < count; n++)
                        if (lines[c][offset + n])
                            page.drawText(lines[c][offset + n], { x: margin + c * col, y: y - n * 12, size: 9, font });
                y -= count * 12 + 9;
                remaining -= count;
                offset += count;
                if (remaining > 0) {
                    newPage();
                    header();
                }
            }
            page.drawLine({ start: { x: margin, y: y + 3 }, end: { x: margin + width, y: y + 3 }, thickness: .3, color: rgb(.8, .85, .81) });
        }
        if (!section.rows.length) {
            page.drawText('Sin registros en el periodo.', { x: margin, y, size: 10, font });
            y -= 20;
        }
        y -= 22;
    }
    const pages = pdf.getPages();
    pages.forEach((p, i) => p.drawText(`Generado ${new Date().toISOString()} · ${i + 1}/${pages.length} · Documento interno, sin formato oficial prescrito`, { x: margin, y: 25, size: 8, font, color: rgb(.4, .45, .42) }));
    return pdf.save();
}
