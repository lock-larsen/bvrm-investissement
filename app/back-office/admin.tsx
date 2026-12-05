'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/button';
import { fmt } from '../data';

type Row = Record<string, unknown>;
type Request = {
  id: string; kind: string; amount: string | null; channel: string | null;
  serial_code: string | null; is_activation: boolean; status: string;
  created_at: string; credited_at: string | null;
  first_name: string; last_name: string; kyc_status: string | null;
};
const channelLabel = (channel: string | null) => channel === 'mobile_money' ? 'Mobile Money' : channel === 'bank' ? 'Virement bancaire' : '—';
const statusLabel: Record<string, string> = {
  pending: 'En attente de confirmation de l’agent', processing: 'En traitement',
  completed: 'Crédité', rejected: 'Refusé', cancelled: 'Annulé',
};
const kycLabel: Record<string, string> = { draft: 'Brouillon', submitted: 'Soumis', approved: 'Validé', rejected: 'Refusé' };
const date = (value: string) => new Date(value).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

export default function Admin() {
  const [state, setState] = useState<'loading' | 'login' | 'ready'>('loading');
  const [email, setEmail] = useState('');
  const [requests, setRequests] = useState<Request[]>([]);
  const [onlyPending, setOnlyPending] = useState(true);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch('/api/back-office', { cache: 'no-store' });
    if (r.status === 401) { setState('login'); return; }
    if (!r.ok) throw Error('Back-office temporairement indisponible.');
    const data = await r.json();
    setEmail(data.email);
    setRequests(data.requests);
    setState('ready');
  }, []);

  useEffect(() => { load().catch(() => setState('login')); }, [load]);

  async function post(data: Record<string, unknown>, confirmation = '') {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const r = await fetch('/api/back-office', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
      });
      const result = await r.json().catch(() => ({}));
      if (!r.ok) throw Error(result?.error || 'Action indisponible.');
      if (confirmation) setMessage(confirmation);
      if (data.action !== 'logout') await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Action indisponible.');
    } finally { setBusy(false); }
  }

  const submit = (action: string) => (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const v = new FormData(event.currentTarget);
    post({ action, email: v.get('email'), password: v.get('password') });
  };

  if (state === 'loading') return <main className="subpage"><p role="status">Chargement du back-office…</p></main>;

  if (state === 'login') return (
    <main className="subpage">
      <section className="panel">
        <h1>Back-office BVRM</h1>
        <p>Espace réservé aux administrateurs. Chaque connexion est consignée.</p>
        <form onSubmit={submit('login')}>
          <label>E-mail<input name="email" type="email" required autoComplete="username" /></label>
          <label>Mot de passe<input name="password" type="password" required autoComplete="current-password" /></label>
          <Button type="submit" disabled={busy}>Se connecter</Button>
        </form>
        <p role="status" aria-live="polite">{message}</p>
      </section>
    </main>
  );

  const visible = requests.filter(r => !onlyPending || r.status === 'pending');
  return (
    <main className="subpage">
      <section className="panel">
        <h1>Back-office BVRM</h1>
        <p>Connecté : {email}</p>
        <button className="link" disabled={busy} onClick={() => post({ action: 'logout' })}>Se déconnecter</button>
        <p role="status" aria-live="polite">{message}</p>
        <p>
          <button className={onlyPending ? 'link' : undefined} onClick={() => setOnlyPending(true)} disabled={onlyPending}>En attente</button>
          {' · '}
          <button className={!onlyPending ? 'link' : undefined} onClick={() => setOnlyPending(false)} disabled={!onlyPending}>Toutes les demandes</button>
        </p>
        {visible.map(r => (
          <div className="holding" key={r.id}>
            <b>{r.kind === 'deposit' ? (r.is_activation ? 'Dépôt d’activation' : 'Dépôt') : 'Retrait'}
              {r.serial_code ? <> · <code>{r.serial_code}</code></> : null}</b>
            <span>{r.first_name} {r.last_name} · {r.amount ? fmt(Number(r.amount)) + ' FCFA' : '—'} · {channelLabel(r.channel)}</span>
            <span>{date(r.created_at)}{r.credited_at ? ` · créditée le ${date(r.credited_at)}` : ''} · {statusLabel[r.status] ?? r.status}</span>
            {r.kind === 'deposit' && r.kyc_status && r.kyc_status !== 'approved' && <span>Dossier KYC : {kycLabel[r.kyc_status] ?? r.kyc_status}</span>}
            {r.kind === 'deposit' && r.status === 'pending' && (
              <span>
                {r.kyc_status === 'submitted' && <>
                  <button disabled={busy} onClick={() => post({ action: 'kyc', id: r.id, decision: 'approved' }, 'Dossier KYC validé.')}>Valider le dossier KYC</button>
                  {' '}
                  <button disabled={busy} onClick={() => post({ action: 'kyc', id: r.id, decision: 'rejected' }, 'Dossier KYC refusé.')}>Refuser le dossier</button>
                  {' · '}
                </>}
                <button disabled={busy} onClick={() => post({ action: 'credit', id: r.id }, 'Dépôt crédité : le client est notifié par e-mail.')}>Créditer</button>
                {' '}
                <button disabled={busy} onClick={() => post({ action: 'reject', id: r.id }, 'Dépôt refusé.')}>Refuser</button>
              </span>
            )}
          </div>
        ))}
        {!visible.length && <p>Aucune demande {onlyPending ? 'en attente' : ''}.</p>}
      </section>
    </main>
  );
}
