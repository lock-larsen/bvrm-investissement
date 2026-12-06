// Charge le référentiel de marché BRVM (actions, obligations, indices, cotations).
// Usage : DATABASE_URL=… node scripts/seed-demo.cjs
// La connexion doit porter le rôle bvrm_owner (migrations) : le seed est rejouable.
// Le SQL exécuté est db/011-market-data.sql (source unique, idempotent).
const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');

const file = path.join(__dirname, '..', 'db', '011-market-data.sql');

if (!process.env.DATABASE_URL) {
  console.error('seed-demo : DATABASE_URL est requis.');
  process.exit(1);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
pool
  .query(fs.readFileSync(file, 'utf8'))
  .then(() => console.log('Référentiel de marché chargé (db/011-market-data.sql).'))
  .catch(error => { console.error('seed-demo : échec du chargement.', error.message); process.exitCode = 1; })
  .finally(() => pool.end());
