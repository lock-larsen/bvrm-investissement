import Admin from './admin';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Back-office BVRM',
  robots: { index: false, follow: false },
};

export default function BackOfficePage() {
  return <Admin />;
}
