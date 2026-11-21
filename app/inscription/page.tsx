import { redirect } from 'next/navigation';
import Site from '../site';
import { sessionAccount } from '../../lib/db';

export const dynamic = 'force-dynamic';

export default async function RegistrationPage() {
  const account=await sessionAccount();
  if (account) redirect('/espace');
  return <Site initialPage="Ouverture de compte" verifiedEmail={account?.user.email}/>;
}
