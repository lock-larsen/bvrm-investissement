import Link from 'next/link';
import AccountForm from './account-form';

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ inscription?: string }> }) {
  const { inscription } = await searchParams;
  return <main className="section">
    <Link href="/">← Retour au marché</Link>
    <div className="panel"><AccountForm initialMode={inscription === '1' ? 'signup' : 'login'} /></div>
  </main>;
}
