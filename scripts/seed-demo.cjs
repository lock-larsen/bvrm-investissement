const fs = require('node:fs');
const ts = require('typescript');
const source = fs.readFileSync('app/data.ts', 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const data = {};
new Function('exports', compiled)(data);
const esc = v => v == null ? 'NULL' : typeof v === 'boolean' ? String(v) : typeof v === 'number'
  ? (Number.isFinite(v) ? String(v) : 'NULL') : "'" + String(v).replaceAll("'", "''") + "'";
const rows = [...data.stocks.map(x => ({ ...x, kind:'equity' })),
  ...data.bonds.map(x => ({ ...x, kind:'bond' })), ...data.indices.map(x => ({ ...x, kind:'index' }))];
const values = (r, fields) => '(' + fields.map(k => esc(r[k])).join(',') + ')';
const instruments = rows.map(r => values({...r, tradable:r.kind!=='index'}, ['code','name','kind','country','sector','coupon','maturity','tradable']));
const quotes = rows.map(r => values({...r, date:'2026-11-06T18:00:00Z', source:'prototype-demo'}, ['code','date','source','price','change']));
process.stdout.write(
  'INSERT INTO bvrm.instrument(code,name,kind,country,sector,coupon,maturity_label,tradable_demo) VALUES\n' +
  instruments.join(',\n') + '\nON CONFLICT DO NOTHING;\n' +
  'INSERT INTO bvrm.quote(code,quoted_at,source,price,variation) VALUES\n' +
  quotes.join(',\n') + '\nON CONFLICT DO NOTHING;\n'
);
