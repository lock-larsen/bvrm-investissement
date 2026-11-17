import Site from './site';

export default async function Home({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  const { vue } = await searchParams;
  return <Site initialPage={['Cotations', 'Obligations', 'À propos', 'Assistance'].includes(vue ?? '') ? vue : 'Accueil'} />;
}
