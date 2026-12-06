import { redirect } from 'next/navigation';
import Site from '../site';
import { verifiedUser } from '../../lib/auth';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const user = await verifiedUser();
  if (user) redirect('/espace');
  return <Site initialPage="Connexion"/>;
}
