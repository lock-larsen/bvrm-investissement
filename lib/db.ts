import 'server-only';
import { neon } from '@neondatabase/serverless';
import { verifiedUser } from './auth';

export function database() {
  return neon(process.env.DATABASE_URL!);
}

export async function investor() {
  const user = await verifiedUser();
  if (!user) return null;
  const sql = database();
  const name = user.name.trim().slice(0, 120);
  const run = <T,>(queries: (db: typeof sql) => T[]) => sql.transaction(db => [
    db`select set_config('bvrm.user_id', ${user.id}, true)`,
    db`insert into bvrm.profile(user_id,full_name) values(${user.id},${name.length >= 2 ? name : 'Investisseur'}) on conflict do nothing`,
    ...queries(db as typeof sql) as ReturnType<typeof sql>[],
  ]).then(rows => rows.slice(2));
  return { user, run };
}
