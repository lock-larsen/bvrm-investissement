// Crée ou met à jour un compte admin du back-office BVRM.
// Usage : DATABASE_URL=… node scripts/create-staff.cjs admin@exemple.com "Nom affiché" "MotDePasse123!"
// La connexion doit porter le rôle bvrm_owner (migrations) : la table bvrm.staff
// n'est inscriptible que par lui.
const { randomBytes, scryptSync } = require('node:crypto');
const { Pool } = require('pg');

const [, , emailArg, nameArg, passwordArg] = process.argv;
const fail = message => { console.error(`create-staff : ${message}`); process.exit(1); };

if (!emailArg || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailArg)) fail('e-mail invalide.');
if (!nameArg || nameArg.length < 2 || nameArg.length > 80) fail('nom affiché invalide (2 à 80 caractères).');
if (!passwordArg || passwordArg.length < 8) fail('mot de passe requis (8 caractères minimum).');

const salt = randomBytes(16);
const derived = scryptSync(passwordArg, salt, 64);
const hash = `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
pool.query(
  `insert into bvrm.staff (email, display_name, password_hash) values ($1, $2, $3)
   on conflict (email) do update set display_name = excluded.display_name,
                                     password_hash = excluded.password_hash`,
  [emailArg.trim().toLowerCase(), nameArg, hash],
)
  .then(() => console.log(`Admin ${emailArg.trim().toLowerCase()} enregistré.`))
  .catch(error => { console.error('create-staff : échec de l’écriture.', error.message); process.exitCode = 1; })
  .finally(() => pool.end());
