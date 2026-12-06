// Enregistre dans l'annuaire bvrm.staff un admin du back-office BVRM déjà géré
// par Neon Auth (compte existant, e-mail vérifié, rôle « admin » dans la console
// Neon). Usage :
//   DATABASE_URL=… node scripts/add-staff.cjs admin@exemple.com "Nom complet" "+2250700000000"
// La connexion doit porter le rôle bvrm_owner (migrations) : la table bvrm.staff
// est en FORCE ROW LEVEL SECURITY et n'est inscriptible que par lui.
const { Pool } = require('pg');

const [, , emailArg, nameArg, phoneArg] = process.argv;
const fail = message => { console.error(`add-staff : ${message}`); process.exit(1); };

if (!emailArg || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(emailArg)) fail('e-mail invalide.');
if (!nameArg || nameArg.trim().length < 2 || nameArg.trim().length > 80) fail('nom complet invalide (2 à 80 caractères).');
if (phoneArg !== undefined && phoneArg !== '' && !/^\+[1-9][0-9]{7,14}$/.test(phoneArg)) fail('téléphone invalide (format international, ex. +2250700000000).');

const email = emailArg.trim().toLowerCase();
const fullName = nameArg.trim();
const phone = phoneArg && phoneArg !== '' ? phoneArg : null;

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
pool.query(
  `insert into bvrm.staff (email, full_name, phone) values ($1, $2, $3)
   on conflict (email) do update set full_name = excluded.full_name,
                                     phone = excluded.phone`,
  [email, fullName, phone],
)
  .then(() => console.log(`Admin ${email} enregistré dans le back-office.`))
  .catch(error => { console.error('add-staff : échec de l’écriture.', error.message); process.exitCode = 1; })
  .finally(() => pool.end());
