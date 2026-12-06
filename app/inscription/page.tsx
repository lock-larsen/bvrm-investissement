import { redirect } from 'next/navigation';
import Site from '../site';
import { AuthUnavailableError } from '../../lib/auth';
import { sessionAccount } from '../../lib/db';

export const dynamic = 'force-dynamic';

export default async function RegistrationPage() {
  let account: Awaited<ReturnType<typeof sessionAccount>>;
  try {
    account = await sessionAccount();
  } catch (error) {
    if (!(error instanceof AuthUnavailableError)) throw error;
    console.warn('Ouverture de compte : vérification de session Neon Auth indisponible.');
    return <Site initialPage="Ouverture de compte" />;
  }
  if (account) redirect('/espace');
  return <Site initialPage="Ouverture de compte" />;
}
