import Link from 'next/link';
import { redirect } from 'next/navigation';
import { verifiedUser } from '../../lib/auth';
import Dashboard from './dashboard';

export const dynamic = 'force-dynamic';

export default async function InvestorPage({ searchParams }: { searchParams: Promise<{ titre?: string }> }) {
  if (!(await verifiedUser())) redirect('/compte');
  const { titre } = await searchParams;
  return <main className="section">
    <Link href="/">← Retour au marché</Link>
    <h1>Mon espace investisseur</h1>
    <p>Portefeuille de démonstration · Aucun mouvement d’argent réel.</p>
    <Dashboard instrument={titre} />
  </main>;
}
