export interface ExportSection {
  heading: string;
  headers: string[];
  rows: (string | number | null | undefined)[][];
}

export interface PdfReportDoc {
  title: string;
  subtitle: string;
  summary: [string, string][];
  sections: ExportSection[];
}

function escapeCsvCell(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  let s = String(raw);
  if (/^[=+@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Generates a UTF-8 CSV buffer (with BOM so Excel renders PHP/Unicode cleanly). */
export function toCsv(sections: ExportSection[]): Buffer {
  const lines: string[] = [];
  sections.forEach((sec, idx) => {
    if (idx > 0) lines.push('');
    lines.push(escapeCsvCell(sec.heading));
    lines.push(sec.headers.map(escapeCsvCell).join(','));
    for (const row of sec.rows) {
      lines.push(row.map(escapeCsvCell).join(','));
    }
  });
  return Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`, 'utf8');
}

function pdfText(s: string): string {
  // Built-in Helvetica uses WinAnsiEncoding; replace Philippine Peso sign and non-ASCII safely.
  const ascii = s.replace(/₱/g, 'PHP ').replace(/[^\x20-\x7E]/g, ' ');
  return ascii.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function fitCol(s: string, maxChars: number): string {
  if (s.length <= maxChars) return s;
  return maxChars > 3 ? `${s.slice(0, maxChars - 1)}~` : s.slice(0, maxChars);
}

/**
 * Dependency-free PDF 1.4 report generator using built-in Helvetica / Helvetica-Bold fonts.
 * Produces multi-page Letter documents with aligned fixed-width columns and valid xref offsets.
 */
export function toPdf(doc: PdfReportDoc): Buffer {
  const PAGE_W = 612;
  const PAGE_H = 792;
  const MARGIN_X = 40;
  const TOP_Y = 752;
  const BOTTOM_Y = 48;
  const CONTENT_W = PAGE_W - MARGIN_X * 2;

  const pages: string[][] = [];
  let ops: string[] = [];
  let y = TOP_Y;

  const pushPage = () => {
    if (ops.length > 0) pages.push(ops);
    ops = [];
    y = TOP_Y;
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < BOTTOM_Y) pushPage();
  };

  const line = (x: number, yPos: number, font: 'F1' | 'F2', size: number, text: string) => {
    ops.push(`BT /${font} ${size} Tf ${x.toFixed(1)} ${yPos.toFixed(1)} Td (${pdfText(text)}) Tj ET`);
  };

  const hRule = (yPos: number) => {
    ops.push(`0.5 w 0.75 0.75 0.75 RG ${MARGIN_X} ${yPos.toFixed(1)} m ${(PAGE_W - MARGIN_X).toFixed(1)} ${yPos.toFixed(1)} l S 0 0 0 RG`);
  };

  // Header
  line(MARGIN_X, y, 'F2', 15, doc.title);
  y -= 18;
  line(MARGIN_X, y, 'F1', 9, doc.subtitle);
  y -= 10;
  hRule(y);
  y -= 16;

  // Summary pairs
  for (const [k, v] of doc.summary) {
    ensureSpace(14);
    line(MARGIN_X, y, 'F2', 9, `${k}:`);
    line(MARGIN_X + 170, y, 'F1', 9, v);
    y -= 13;
  }

  for (const sec of doc.sections) {
    y -= 10;
    ensureSpace(34);
    line(MARGIN_X, y, 'F2', 11, sec.heading);
    y -= 14;

    const cols = Math.max(1, sec.headers.length);
    const colW = CONTENT_W / cols;
    const maxChars = Math.max(8, Math.floor(colW / 5.2));

    // Table headers
    sec.headers.forEach((h, i) => {
      line(MARGIN_X + i * colW, y, 'F2', 8.5, fitCol(h, maxChars));
    });
    y -= 5;
    hRule(y);
    y -= 12;

    if (sec.rows.length === 0) {
      line(MARGIN_X, y, 'F1', 8.5, '(No rows)');
      y -= 13;
      continue;
    }

    for (const row of sec.rows) {
      ensureSpace(13);
      sec.headers.forEach((_, i) => {
        const val = row[i] === null || row[i] === undefined ? '' : String(row[i]);
        line(MARGIN_X + i * colW, y, 'F1', 8.5, fitCol(val, maxChars));
      });
      y -= 12;
    }
  }

  pushPage();

  // Assemble PDF objects:
  // 1: Catalog, 2: Pages, 3: Helvetica (F1), 4: Helvetica-Bold (F2), then per-page [Page, Content]
  const objects: string[] = [];
  const pageIds: number[] = [];
  const firstPageObj = 5;
  for (let i = 0; i < pages.length; i++) {
    pageIds.push(firstPageObj + i * 2);
  }

  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';

  pages.forEach((pageOps, i) => {
    const pageId = firstPageObj + i * 2;
    const contentId = pageId + 1;
    const stream = pageOps.join('\n');
    const len = Buffer.byteLength(stream, 'latin1');
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId] = `<< /Length ${len} >>\nstream\n${stream}\nendstream`;
  });

  const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n', 'ascii')];
  const offsets: number[] = [0];
  let cursor = chunks[0].length;

  for (let id = 1; id < objects.length; id++) {
    offsets[id] = cursor;
    const entry = Buffer.from(`${id} 0 obj\n${objects[id]}\nendobj\n`, 'latin1');
    chunks.push(entry);
    cursor += entry.length;
  }

  const xrefPos = cursor;
  const xrefLines = [`xref`, `0 ${objects.length}`, `0000000000 65535 f `];
  for (let id = 1; id < objects.length; id++) {
    xrefLines.push(`${String(offsets[id]).padStart(10, '0')} 00000 n `);
  }
  const trailer =
    `${xrefLines.join('\n')}\n` +
    `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\n` +
    `startxref\n${xrefPos}\n%%EOF\n`;
  chunks.push(Buffer.from(trailer, 'ascii'));

  return Buffer.concat(chunks);
}
