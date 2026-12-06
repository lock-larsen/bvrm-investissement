import { redirect } from 'next/navigation';
import Site from '../site';
import { AuthUnavailableError, sessionUser } from '../../lib/auth';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  let user: Awaited<ReturnType<typeof sessionUser>> = null;
  try {
    user = await sessionUser();
  } catch (error) {
    if (!(error instanceof AuthUnavailableError)) throw error;
  }
  if (user) redirect('/espace');
  return <Site initialPage="Connexion" />;
}
