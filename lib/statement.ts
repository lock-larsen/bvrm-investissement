import 'server-only';
import { deflateRawSync } from 'node:zlib';

export type StatementOperation = {
  date: string | null;
  label: string;
  channel: string | null;
  amount: number | null;
  serial: string | null;
  status: string;
};

export type StatementOrder = {
  date: string | null;
  code: string;
  side: string;
  orderType: string;
  quantity: number;
  unitPrice: number | null;
  gross: number;
  fee: number;
  status: string;
};

export type StatementPosition = {
  code: string;
  available: number;
  reserved: number;
};

export type StatementData = {
  holder: { name: string; email: string; generatedAt: Date };
  wallet: { available: number; reserved: number };
  positions: StatementPosition[];
  operations: StatementOperation[];
  orders: StatementOrder[];
};

export type StatementFormat = 'csv' | 'xlsx' | 'pdf';

const money = (value: number | null) =>
  value === null ? '—' : `${Math.round(value).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' ')} FCFA`;
const dateTime = (value: string | null) =>
  value ? new Date(value).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

const csvField = (value: string | number | null) => {
  const text = value === null ? '' : String(value);
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export function statementCsv(data: StatementData): string {
  const rows: (string | number | null)[][] = [
    ['Relevé de compte BVRM Investissement'],
    ['Titulaire', data.holder.name],
    ['Adresse e-mail', data.holder.email],
    ['Édité le', dateTime(data.holder.generatedAt.toISOString())],
    ['Devise', 'FCFA (XOF)'],
    [],
    ['Espèces disponibles', data.wallet.available],
    ['Espèces réservées', data.wallet.reserved],
    [],
    ['Positions'],
    ['Titre', 'Quantité disponible', 'Quantité réservée'],
    ...data.positions.map(p => [p.code, p.available, p.reserved]),
    [],
    ['Opérations'],
    ['Date', 'Opération', 'Canal', 'Montant', 'N° de série', 'Statut'],
    ...data.operations.map(o => [dateTime(o.date), o.label, o.channel, o.amount, o.serial, o.status]),
    [],
    ['Ordres'],
    ['Date', 'Titre', 'Sens', 'Type', 'Quantité', 'Prix unitaire', 'Montant brut', 'Frais', 'Statut'],
    ...data.orders.map(o => [
      dateTime(o.date), o.code, o.side, o.orderType, o.quantity, o.unitPrice, o.gross, o.fee, o.status,
    ]),
  ];
  return '\uFEFF' + rows.map(row => row.map(csvField).join(';')).join('\r\n');
}

type Cell = { type: 'text' | 'number'; value: string | number; bold?: boolean };

const xmlEscape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

const colLetter = (index: number) => {
  let n = index;
  let letters = '';
  do { letters = String.fromCharCode(65 + n % 26) + letters; n = Math.floor(n / 26) - 1; } while (n >= 0);
  return letters;
};

function sheetXml(rows: Cell[][]): string {
  const body = rows.map((row, r) => {
    const cells = row.map((cell, c) => {
      if (cell === undefined || cell === null) return '';
      const ref = `${colLetter(c)}${r + 1}`;
      if (cell.type === 'number') return `<c r="${ref}"${cell.bold ? ' s="1"' : ''}><v>${cell.value}</v></c>`;
      return `<c r="${ref}" t="inlineStr"${cell.bold ? ' s="1"' : ''}><is><t xml:space="preserve">${xmlEscape(String(cell.value))}</t></is></c>`;
    }).join('');
    return `<row r="${r + 1}">${cells}</row>`;
  }).join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + `<sheetData>${body}</sheetData></worksheet>`;
}

let crcTable: Uint32Array | null = null;
function crc32(bytes: Uint8Array): number {
  crcTable ??= (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1;
      table[n] = c >>> 0;
    }
    return table;
  })();
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ crc >>> 8;
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(entries: { name: string; data: Uint8Array }[]): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const compressed = Uint8Array.from(deflateRawSync(entry.data));
    const crc = crc32(entry.data);
    const local = new Uint8Array(30 + nameBytes.length);
    const view = new DataView(local.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, 0, true);
    view.setUint16(8, 8, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, compressed.length, true);
    view.setUint32(22, entry.data.length, true);
    view.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    chunks.push(local, compressed);
    const dir = new Uint8Array(46 + nameBytes.length);
    const dirView = new DataView(dir.buffer);
    dirView.setUint32(0, 0x02014b50, true);
    dirView.setUint16(4, 20, true);
    dirView.setUint16(6, 20, true);
    dirView.setUint16(10, 8, true);
    dirView.setUint32(16, crc, true);
    dirView.setUint32(20, compressed.length, true);
    dirView.setUint32(24, entry.data.length, true);
    dirView.setUint16(28, nameBytes.length, true);
    dirView.setUint32(42, offset, true);
    dir.set(nameBytes, 46);
    central.push(dir);
    offset += local.length + compressed.length;
  }
  const centralSize = central.reduce((n, part) => n + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, entries.length, true);
  endView.setUint16(10, entries.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, offset, true);
  return Uint8Array.from([...Buffer.concat(chunks), ...Buffer.concat(central), ...end]);
}

export function statementXlsx(data: StatementData): Uint8Array {
  const synthesis: Cell[][] = [
    [{ type: 'text', value: 'Relevé de compte BVRM Investissement', bold: true }],
    [{ type: 'text', value: 'Titulaire' }, { type: 'text', value: data.holder.name }],
    [{ type: 'text', value: 'Adresse e-mail' }, { type: 'text', value: data.holder.email }],
    [{ type: 'text', value: 'Édité le' }, { type: 'text', value: dateTime(data.holder.generatedAt.toISOString()) }],
    [{ type: 'text', value: 'Devise' }, { type: 'text', value: 'FCFA (XOF)' }],
    [],
    [{ type: 'text', value: 'Espèces disponibles' }, { type: 'number', value: data.wallet.available }],
    [{ type: 'text', value: 'Espèces réservées' }, { type: 'number', value: data.wallet.reserved }],
  ];
  const operations: Cell[][] = [
    ['Date', 'Opération', 'Canal', 'Montant (FCFA)', 'N° de série', 'Statut'].map(h => ({ type: 'text' as const, value: h, bold: true })),
    ...data.operations.map(o => [
      { type: 'text' as const, value: dateTime(o.date) },
      { type: 'text' as const, value: o.label },
      { type: 'text' as const, value: o.channel ?? '' },
      { type: 'number' as const, value: o.amount ?? 0 },
      { type: 'text' as const, value: o.serial ?? '' },
      { type: 'text' as const, value: o.status },
    ]),
  ];
  const orders: Cell[][] = [
    ['Date', 'Titre', 'Sens', 'Type', 'Quantité', 'Prix unitaire (FCFA)', 'Montant brut (FCFA)', 'Frais (FCFA)', 'Statut']
      .map(h => ({ type: 'text' as const, value: h, bold: true })),
    ...data.orders.map(o => [
      { type: 'text' as const, value: dateTime(o.date) },
      { type: 'text' as const, value: o.code },
      { type: 'text' as const, value: o.side },
      { type: 'text' as const, value: o.orderType },
      { type: 'number' as const, value: o.quantity },
      { type: 'number' as const, value: o.unitPrice ?? 0 },
      { type: 'number' as const, value: o.gross },
      { type: 'number' as const, value: o.fee },
      { type: 'text' as const, value: o.status },
    ]),
  ];
  const positions: Cell[][] = [
    ['Titre', 'Quantité disponible', 'Quantité réservée'].map(h => ({ type: 'text' as const, value: h, bold: true })),
    ...data.positions.map(p => [
      { type: 'text' as const, value: p.code },
      { type: 'number' as const, value: p.available },
      { type: 'number' as const, value: p.reserved },
    ]),
  ];
  const sheets = [
    { name: 'Synthèse', rows: synthesis },
    { name: 'Opérations', rows: operations },
    { name: 'Ordres', rows: orders },
    { name: 'Positions', rows: positions },
  ];
  const workbookTags = sheets.map((s, i) =>
    `<sheet name="${xmlEscape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('');
  const workbookRels = sheets.map((s, i) =>
    `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
    + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
    + `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`
    + `<Default Extension="xml" ContentType="application/xml"/>`
    + `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`
    + sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
    + `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
  const encoder = new TextEncoder();
  const encode = (text: string) => encoder.encode(text);
  return zip([
    { name: '[Content_Types].xml', data: encode(contentTypes) },
    { name: '_rels/.rels', data: encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') },
    { name: 'xl/workbook.xml', data: encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${workbookTags}</sheets></workbook>`) },
    { name: 'xl/_rels/workbook.xml.rels', data: encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${workbookRels}</Relationships>`) },
    { name: 'xl/styles.xml', data: encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="10"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>') },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: encode(sheetXml(s.rows)) })),
  ]);
}

const winAnsi = (text: string) =>
  text.replace(/\u2014/g, '\u0097').replace(/\u2019/g, '\u0092').replace(/\u2026/g, '\u0085');

const pdfEscape = (text: string) =>
  winAnsi(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

const pad = (text: string, width: number) =>
  text.length <= width ? text.padEnd(width) : text.slice(0, width - 1) + '…';

const columns = (parts: string[]) => parts.join(' ');

export function statementPdf(data: StatementData): Uint8Array {
  const W = 595.28;
  const H = 841.89;
  const left = 48;
  const bottom = 56;
  const pages: string[] = [];
  let lines: string[] = [];
  let y = H - 72;

  const text = (x: number, size: number, font: string, value: string) =>
    `BT /${font} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${pdfEscape(value)}) Tj ET`;
  const push = (line: string) => { lines.push(line); y -= 13.5; };
  const newPage = () => { if (lines.length) { pages.push(lines.join('\n')); lines = []; } y = H - 72; };
  const ensure = (count = 1) => { if (y - count * 13.5 < bottom) newPage(); };
  const heading = (value: string) => { ensure(2); y -= 6; push(text(left, 12.5, 'F2', value)); y -= 2; };
  const info = (label: string, value: string) => { ensure(); push(text(left, 9.5, 'F1', label) + ' ' + text(left + 130, 9.5, 'F2', value)); };
  const tableHead = (cells: string[]) => { ensure(2); push(text(left, 8.5, 'F2', columns(cells))); };
  const tableRow = (cells: string[]) => { ensure(); push(text(left, 8, 'F3', columns(cells))); };

  push(text(left, 17, 'F2', 'Relevé de compte — BVRM Investissement'));
  y -= 4;
  push(text(left, 9, 'F1', 'Document généré automatiquement. Montants exprimés en francs CFA (XOF).'));
  y -= 6;
  info('Titulaire', data.holder.name);
  info('Adresse e-mail', data.holder.email);
  info('Édité le', dateTime(data.holder.generatedAt.toISOString()));
  y -= 4;
  heading('Synthèse du compte');
  tableRow([
    pad('Espèces disponibles', 24), pad(money(data.wallet.available), 18),
    pad('Espèces réservées', 20), money(data.wallet.reserved),
  ]);
  const totalTitles = data.positions.reduce((n, p) => n + p.available + p.reserved, 0);
  tableRow([pad('Titres détenus', 24), pad(String(totalTitles), 18), pad('Lignes', 20), String(data.positions.length)]);

  heading('Positions');
  if (data.positions.length) {
    tableHead([pad('Titre', 12), pad('Disponible', 14), pad('Réservée', 14)]);
    for (const p of data.positions) tableRow([pad(p.code, 12), pad(String(p.available), 14), pad(String(p.reserved), 14)]);
  } else {
    push(text(left, 9, 'F1', 'Aucune ligne de titres.'));
  }

  heading('Opérations');
  if (data.operations.length) {
    tableHead([pad('Date', 17), pad('Opération', 20), pad('Canal', 16), pad('Montant', 15), pad('N° série', 18), 'Statut']);
    for (const o of data.operations) {
      tableRow([pad(dateTime(o.date), 17), pad(o.label, 20), pad(o.channel ?? '—', 16), pad(money(o.amount), 15), pad(o.serial ?? '—', 18), o.status]);
    }
  } else {
    push(text(left, 9, 'F1', 'Aucune opération enregistrée.'));
  }

  heading('Ordres');
  if (data.orders.length) {
    tableHead([pad('Date', 17), pad('Titre', 14), pad('Sens', 6), pad('Type', 12), pad('Qté', 8), pad('Prix unitaire', 12), pad('Montant brut', 14), pad('Frais', 12), 'Statut']);
    for (const o of data.orders) {
      tableRow([
        pad(dateTime(o.date), 17), pad(o.code, 14), pad(o.side, 6), pad(o.orderType, 12),
        pad(String(o.quantity), 8), pad(money(o.unitPrice), 12), pad(money(o.gross), 14),
        pad(money(o.fee), 12), o.status,
      ]);
    }
  } else {
    push(text(left, 9, 'F1', 'Aucun ordre transmis.'));
  }
  newPage();

  const pageCount = Math.max(pages.length, 1);
  const fontBase = 3 + pageCount * 2;
  const fontsDict = `<< /F1 ${fontBase} 0 R /F2 ${fontBase + 1} 0 R /F3 ${fontBase + 2} 0 R >>`;
  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${Array.from({ length: pageCount }, (_, i) => `${3 + i * 2} 0 R`).join(' ')}] /Count ${pageCount} >>`,
    ...pages.flatMap((_, i) => [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources ${fontsDict} /Contents ${4 + i * 2} 0 R >>`,
      `<< /Length ${Buffer.byteLength(pages[i], 'latin1')} >>\nstream\n${pages[i]}\nendstream`,
    ]),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Uint8Array.from(Buffer.from(pdf, 'latin1'));
}
