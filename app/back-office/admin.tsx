'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ArrowLeftRight, BadgeCheck, CircleDollarSign, LogOut, ShieldX } from 'lucide-react';
import { fmt } from '../data';

type Request = {
  id: string; kind: string; amount: string | null; channel: string | null;
  serial_code: string | null; is_activation: boolean; status: string;
  created_at: string; credited_at: string | null;
  first_name: string; last_name: string; kyc_status: string | null;
};
type Tab = 'operations' | 'kyc';

const channelLabel = (channel: string | null) => channel === 'mobile_money' ? 'Mobile Money' : channel === 'bank' ? 'Virement bancaire' : '—';
const statusLabel: Record<string, string> = {
  pending: 'En attente de confirmation de l’agent', processing: 'En traitement',
  completed: 'Crédité', rejected: 'Refusé', cancelled: 'Annulé',
};
const kycLabel: Record<string, string> = { draft: 'Brouillon', submitted: 'Soumis', approved: 'Validé', rejected: 'Refusé' };
const date = (value: string) => new Date(value).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

const statusPill: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-700',
  processing: 'bg-sky-50 text-sky-700',
  completed: 'bg-emerald-50 text-emerald-700',
  rejected: 'bg-rose-50 text-rose-700',
  cancelled: 'bg-slate-100 text-slate-500',
};
const kycPill: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-500',
  submitted: 'bg-amber-50 text-amber-700',
  rejected: 'bg-rose-50 text-rose-700',
  approved: 'bg-emerald-50 text-emerald-700',
};
const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-[#0a2f5c] focus:ring-2 focus:ring-[#0a2f5c]/15';
const actionBase = 'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';
const navItem = 'flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold transition';

function KycInfo({ kyc }: { kyc: string | null }) {
  if (!kyc) return null;
  return (
    <p className="flex items-center gap-1.5">
      <span className="text-slate-400">Dossier KYC :</span>
      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${kycPill[kyc] ?? 'bg-slate-100 text-slate-500'}`}>
        {kycLabel[kyc] ?? kyc}
      </span>
    </p>
  );
}

export default function Admin() {
  const [state, setState] = useState<'loading' | 'login' | 'ready'>('loading');
  const [email, setEmail] = useState('');
  const [requests, setRequests] = useState<Request[]>([]);
  const [tab, setTab] = useState<Tab>('operations');
  const [showAll, setShowAll] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState<'ok' | 'error'>('ok');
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
      if (confirmation) { setMessageType('ok'); setMessage(confirmation); }
      if (data.action !== 'logout') await load();
    } catch (error) {
      setMessageType('error');
      setMessage(error instanceof Error ? error.message : 'Action indisponible.');
    } finally { setBusy(false); }
  }

  const submit = (action: string) => (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const v = new FormData(event.currentTarget);
    post({ action, email: v.get('email'), password: v.get('password') });
  };

  if (state === 'loading') return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50">
      <p role="status" className="text-sm text-slate-500">Chargement du back-office…</p>
    </main>
  );

  if (state === 'login') return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <img src="/logo-bvrm.jpg" alt="Logo BVRM Investissement" width={64} height={64} className="h-16 w-16 rounded-xl shadow-sm" />
          <h1 className="text-2xl font-bold text-[#0a2f5c]">Back-office BVRM</h1>
          <p className="text-sm text-slate-500">Espace réservé aux administrateurs. Chaque connexion est consignée.</p>
        </div>
        <form onSubmit={submit('login')} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <label className="block text-xs font-semibold uppercase tracking-wide text-[#0a2f5c]">
            E-mail
            <input name="email" type="email" required autoComplete="username" className={inputClass} />
          </label>
          <label className="mt-4 block text-xs font-semibold uppercase tracking-wide text-[#0a2f5c]">
            Mot de passe
            <input name="password" type="password" required autoComplete="current-password" className={inputClass} />
          </label>
          <button type="submit" disabled={busy}
            className="mt-6 w-full rounded-lg bg-[#0a2f5c] py-2.5 text-sm font-semibold text-white transition hover:bg-[#12457f] disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? 'Connexion…' : 'Se connecter'}
          </button>
          {message && (
            <p role="status" aria-live="polite" className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-center text-sm text-rose-700">{message}</p>
          )}
        </form>
        <p className="mt-6 text-center text-xs text-slate-400">BVRM Investissement — console d’administration</p>
      </div>
    </main>
  );

  const pendingCount = requests.filter(r => r.status === 'pending').length;
  const kycQueue = requests.filter(r => r.status === 'pending' && r.kyc_status === 'submitted');
  const operations = requests
    .filter(r => r.kind === 'deposit' || r.kind === 'withdrawal')
    .filter(r => !(!showAll && r.status !== 'pending'))
    .sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || b.created_at.localeCompare(a.created_at));

  const navItems: { key: Tab; label: string; count: number }[] = [
    { key: 'operations', label: 'Dépôts & retraits', count: pendingCount },
    { key: 'kyc', label: 'Vérifications KYC', count: kycQueue.length },
  ];
  const NavIcon = { operations: ArrowLeftRight, kyc: BadgeCheck } as const;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      <aside className="flex flex-col bg-[#0a2f5c] text-white lg:sticky lg:top-0 lg:h-screen lg:w-64 lg:shrink-0">
        <div className="flex items-center gap-3 px-4 pt-4 lg:px-5 lg:pb-2 lg:pt-5">
          <img src="/logo-bvrm.jpg" alt="Logo BVRM Investissement" width={40} height={40} className="h-10 w-10 rounded-lg" />
          <div>
            <p className="text-sm font-bold leading-tight">BVRM</p>
            <p className="text-xs text-white/60">Back-office</p>
          </div>
        </div>
        <nav className="flex gap-2 overflow-x-auto px-3 py-3 lg:flex-1 lg:flex-col lg:overflow-visible lg:px-3 lg:py-4">
          {navItems.map(({ key, label, count }) => {
            const Icon = NavIcon[key];
            const active = tab === key;
            return (
              <button key={key} onClick={() => setTab(key)}
                className={`${navItem} ${active ? 'bg-white/15 text-white' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}>
                <Icon size={16} />
                <span className="truncate">{label}</span>
                {count > 0 && (
                  <span className="ml-auto rounded-full bg-[#c9a227] px-1.5 text-[11px] font-bold text-[#0a2f5c]">{count}</span>
                )}
              </button>
            );
          })}
        </nav>
        <div className="flex items-center justify-between gap-3 border-t border-white/10 px-4 py-3 lg:block lg:px-5 lg:py-4">
          <p className="hidden truncate text-xs text-white/60 lg:block">Connecté :<br /><b className="text-white">{email}</b></p>
          <p className="truncate text-xs text-white/60 lg:hidden"><b className="text-white">{email}</b></p>
          <button disabled={busy} onClick={() => post({ action: 'logout' })}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-white/30 px-3 py-1.5 text-xs font-semibold transition hover:bg-white/10 disabled:opacity-50">
            <LogOut size={14} /> <span className="hidden sm:inline">Se déconnecter</span>
          </button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
          {message && (
            <p role="status" aria-live="polite"
              className={`mb-5 rounded-xl px-4 py-3 text-sm ${messageType === 'error' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
              {message}
            </p>
          )}
          {tab === 'operations' ? (
            <>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-lg font-bold text-[#0a2f5c]">Dépôts & retraits</h1>
                  <p className="text-sm text-slate-500">Demandes de dépôt d’activation, de recharge et de retrait.</p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setShowAll(false)} disabled={!showAll}
                    className={`rounded-full px-4 py-1.5 text-xs font-semibold transition disabled:cursor-default ${!showAll ? 'bg-[#0a2f5c] text-white' : 'border border-slate-300 bg-white text-slate-600 hover:border-[#0a2f5c] disabled:opacity-50'}`}>
                    En attente ({pendingCount})
                  </button>
                  <button onClick={() => setShowAll(true)} disabled={showAll}
                    className={`rounded-full px-4 py-1.5 text-xs font-semibold transition disabled:cursor-default ${showAll ? 'bg-[#0a2f5c] text-white' : 'border border-slate-300 bg-white text-slate-600 hover:border-[#0a2f5c] disabled:opacity-50'}`}>
                    Toutes
                  </button>
                </div>
              </div>
              {operations.map(r => (
                <article key={r.id} className="mb-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-[#0a2f5c]">
                      {r.kind === 'deposit' ? (r.is_activation ? 'Dépôt d’activation' : 'Dépôt') : 'Retrait'}
                    </h2>
                    {r.serial_code && (
                      <code className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold tracking-wide text-[#0a2f5c]">{r.serial_code}</code>
                    )}
                    <span className={`ml-auto rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusPill[r.status] ?? 'bg-slate-100 text-slate-500'}`}>
                      {statusLabel[r.status] ?? r.status}
                    </span>
                  </div>
                  <div className="mt-3 grid gap-x-6 gap-y-1 text-sm text-slate-600 sm:grid-cols-2">
                    <p><span className="text-slate-400">Client :</span> <b className="text-[#0a2f5c]">{r.first_name} {r.last_name}</b></p>
                    <p><span className="text-slate-400">Montant :</span> <b className="text-[#0a2f5c]">{r.amount ? fmt(Number(r.amount)) + ' FCFA' : '—'}</b></p>
                    <p><span className="text-slate-400">Canal :</span> {channelLabel(r.channel)}</p>
                    <p>
                      <span className="text-slate-400">Demande :</span> {date(r.created_at)}
                      {r.credited_at ? ` · créditée le ${date(r.credited_at)}` : ''}
                    </p>
                    <KycInfo kyc={r.kyc_status} />
                  </div>
                  {r.kind === 'deposit' && r.status === 'pending' && (
                    <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                      <button disabled={busy} onClick={() => post({ action: 'credit', id: r.id }, 'Dépôt crédité : le client est notifié par e-mail.')}
                        className={`${actionBase} bg-emerald-600 px-4 text-white hover:bg-emerald-700`}>
                        <CircleDollarSign size={14} /> Créditer
                      </button>
                      <button disabled={busy} onClick={() => post({ action: 'reject', id: r.id }, 'Dépôt refusé.')}
                        className={`${actionBase} border border-rose-200 text-rose-600 hover:bg-rose-50`}>
                        Refuser
                      </button>
                      {r.kyc_status !== 'approved' && (
                        <p className="w-full text-xs text-slate-400">
                          Le dossier KYC doit être validé avant créditure — voir l’onglet Vérifications KYC.
                        </p>
                      )}
                    </div>
                  )}
                </article>
              ))}
              {!operations.length && (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 py-16 text-center">
                  <p className="text-sm text-slate-500">Aucune demande {showAll ? '' : 'en attente'}.</p>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="mb-5">
                <h1 className="text-lg font-bold text-[#0a2f5c]">Vérifications des dossiers KYC</h1>
                <p className="text-sm text-slate-500">
                  Validez l’identité des clients avant de créditer leurs dépôts. Un dossier validé débloque la créditure.
                </p>
              </div>
              {kycQueue.map(r => (
                <article key={r.id} className="mb-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-[#0a2f5c]">{r.first_name} {r.last_name}</h2>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${kycPill[r.kyc_status ?? ''] ?? 'bg-slate-100 text-slate-500'}`}>
                      Dossier {kycLabel[r.kyc_status ?? ''] ?? r.kyc_status}
                    </span>
                    {r.serial_code && (
                      <code className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold tracking-wide text-[#0a2f5c]">{r.serial_code}</code>
                    )}
                  </div>
                  <div className="mt-3 grid gap-x-6 gap-y-1 text-sm text-slate-600 sm:grid-cols-2">
                    <p><span className="text-slate-400">Opération :</span> {r.kind === 'deposit' ? (r.is_activation ? 'Dépôt d’activation' : 'Dépôt') : 'Retrait'}</p>
                    <p><span className="text-slate-400">Montant :</span> <b className="text-[#0a2f5c]">{r.amount ? fmt(Number(r.amount)) + ' FCFA' : '—'}</b></p>
                    <p><span className="text-slate-400">Demande :</span> {date(r.created_at)}</p>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                    <button disabled={busy} onClick={() => post({ action: 'kyc', id: r.id, decision: 'approved' }, 'Dossier KYC validé.')}
                      className={`${actionBase} bg-[#0a2f5c] text-white hover:bg-[#12457f]`}>
                      <BadgeCheck size={14} /> Valider le dossier
                    </button>
                    <button disabled={busy} onClick={() => post({ action: 'kyc', id: r.id, decision: 'rejected' }, 'Dossier KYC refusé.')}
                      className={`${actionBase} border border-rose-200 text-rose-600 hover:bg-rose-50`}>
                      <ShieldX size={14} /> Refuser le dossier
                    </button>
                    <p className="w-full text-xs text-slate-400">
                      Consultez la pièce d’identité du client dans son espace avant de valider.
                    </p>
                  </div>
                </article>
              ))}
              {!kycQueue.length && (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 py-16 text-center">
                  <p className="text-sm text-slate-500">Aucun dossier en attente de vérification.</p>
                </div>
              )}
            </>
          )}
        </main>
        <footer className="py-6 text-center text-xs text-slate-400">BVRM Investissement — console d’administration</footer>
      </div>
    </div>
  );
}
