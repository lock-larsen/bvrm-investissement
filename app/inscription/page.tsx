import { redirect } from 'next/navigation';
import Site from '../site';
import { accountState, sessionAccount } from '../../lib/db';

export const dynamic = 'force-dynamic';

export default async function RegistrationPage() {
  const account = await sessionAccount();
  if (account) {
    const state = await accountState(account).catch(() => 'incomplete' as const);
    if (state !== 'incomplete') redirect('/espace');
    return <Site initialPage="Ouverture de compte" verifiedEmail={account.user.email} />;
  }
  return <Site initialPage="Ouverture de compte" />;
}
