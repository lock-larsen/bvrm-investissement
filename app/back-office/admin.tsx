'use client';

import { useCallback, useEffect, useState, type ComponentType, type FormEvent } from 'react';
import {
  ArrowDownLeft, ArrowUpRight, BadgeCheck, Ban, Bell, CircleDollarSign, Clock,
  Hourglass, Inbox, LayoutDashboard, LogOut, Menu, RotateCcw, Search, Wallet, X,
} from 'lucide-react';
import { fmt } from '../data';

type Request = {
  id: string; kind: string; amount: string | null; channel: string | null;
  serial_code: string | null; is_activation: boolean; status: string;
  created_at: string; credited_at: string | null; contact_email: string | null;
  first_name: string; last_name: string;
};
type SectionId = 'overview' | 'transactions';
type Filters = { query: string; kind: string; channel: string; status: string; date: string };
const emptyFilters: Filters = { query: '', kind: 'all', channel: 'all', status: 'all', date: '' };
const navItems: { id: SectionId; label: string; icon: ComponentType<{ size?: number | string; className?: string }> }[] = [
  { id: 'overview', label: 'Vue d’ensemble', icon: LayoutDashboard },
  { id: 'transactions', label: 'Dépôts et retraits', icon: Wallet },
];
const channelLabel = (channel: string | null) => channel === 'mobile_money' ? 'Mobile Money' : channel === 'bank' ? 'Virement bancaire' : '—';
const kindLabel = (r: Request) => r.kind === 'deposit' ? (r.is_activation ? 'Dépôt d’activation' : 'Dépôt') : 'Retrait';
const statusLabel: Record<string, string> = {
  pending: 'En attente de l’agent', processing: 'En traitement',
  completed: 'Crédité', rejected: 'Refusé', cancelled: 'Annulé',
};
const statusPill: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/70',
  processing: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200/70',
  completed: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70',
  rejected: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/70',
  cancelled: 'bg-slate-100 text-slate-500 ring-1 ring-slate-200',
};
const date = (value: string) => new Date(value).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-[#0a2f5c] focus:ring-2 focus:ring-[#0a2f5c]/15';
const controlClass = 'w-full rounded-xl border border-[#e5eaf0] bg-white px-3 py-2.5 text-xs font-semibold text-[#0a2f5c] outline-none transition focus:border-[#0a2f5c] focus:ring-2 focus:ring-[#0a2f5c]/15';
const panelClass = 'rounded-2xl border border-[#e5eaf0] bg-white shadow-[0_4px_25px_#0a2f5c08]';
const actionBase = 'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';
const sidebarWidth = 'lg:pl-[272px]';

export default function Admin() {
  const [state, setState] = useState<'loading' | 'login' | 'ready'>('loading');
  const [email, setEmail] = useState('');
  const [requests, setRequests] = useState<Request[]>([]);
  const [section, setSection] = useState<SectionId>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [openMenu, setOpenMenu] = useState<'none' | 'bell' | 'user'>('none');
  const [filters, setFilters] = useState<Filters>(emptyFilters);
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

  const goTo = (target: SectionId) => {
    setSection(target);
    setOpenMenu('none');
    if (!window.matchMedia('(min-width: 1024px)').matches) setSidebarOpen(false);
  };

  const pending = requests.filter(r => r.status === 'pending');
  const setFilter = (key: keyof Filters, value: string) => setFilters(f => ({ ...f, [key]: value }));
  const filtersActive = filters.query !== '' || filters.kind !== 'all' || filters.channel !== 'all' || filters.status !== 'all' || filters.date !== '';
  const query = filters.query.trim().toLowerCase();
  const visible = requests.filter(r => {
    if (filters.kind !== 'all' && r.kind !== filters.kind) return false;
    if (filters.channel !== 'all' && (r.channel ?? '') !== filters.channel) return false;
    if (filters.status !== 'all' && r.status !== filters.status) return false;
    if (filters.date && !r.created_at.startsWith(filters.date)) return false;
    if (query) {
      const haystack = `${r.serial_code ?? ''} ${r.first_name} ${r.last_name} ${r.contact_email ?? ''}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  if (state === 'loading') return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f8fb]">
      <p role="status" className="text-sm text-slate-500">Chargement du back-office…</p>
    </main>
  );

  if (state === 'login') return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[linear-gradient(180deg,#f6f8fb_0%,#eaeff5_100%)] px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <img src="/logo-bvrm.jpg" alt="Logo BVRM Investissement" width={64} height={64} className="h-16 w-16 rounded-2xl shadow-md ring-1 ring-[#0a2f5c]/10" />
          <h1 className="text-2xl font-bold text-[#0a2f5c]">Back-office BVRM</h1>
          <p className="text-sm text-slate-500">Espace réservé aux administrateurs. Chaque connexion est consignée.</p>
        </div>
        <form onSubmit={submit('login')} className={`${panelClass} p-6`}>
          <label className="block text-xs font-semibold uppercase tracking-wide text-[#0a2f5c]">
            E-mail
            <input name="email" type="email" required autoComplete="username" className={inputClass} />
          </label>
          <label className="mt-4 block text-xs font-semibold uppercase tracking-wide text-[#0a2f5c]">
            Mot de passe
            <input name="password" type="password" required autoComplete="current-password" className={inputClass} />
          </label>
          <button type="submit" disabled={busy}
            className="mt-6 w-full rounded-xl bg-[#0a2f5c] py-2.5 text-sm font-semibold text-white transition hover:bg-[#12457f] disabled:cursor-not-allowed disabled:opacity-50">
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

  const currentLabel = navItems.find(n => n.id === section)?.label ?? '';
  const creditedTotal = requests
    .filter(r => r.kind === 'deposit' && r.status === 'completed')
    .reduce((sum, r) => sum + Number(r.amount ?? 0), 0);
  const pendingTotal = pending.reduce((sum, r) => sum + Number(r.amount ?? 0), 0);
  const depositsCount = requests.filter(r => r.kind === 'deposit').length;
  const withdrawalsCount = requests.filter(r => r.kind === 'withdrawal').length;
  const activationsCount = requests.filter(r => r.kind === 'deposit' && r.is_activation).length;

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-50 flex h-16 items-center gap-3 border-b border-[#e5eaf0] bg-white/90 px-4 backdrop-blur-md sm:px-6">
        <button
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#e5eaf0] text-[#0a2f5c] transition hover:bg-slate-50"
          aria-label={sidebarOpen ? 'Masquer la barre latérale' : 'Afficher la barre latérale'}
          aria-expanded={sidebarOpen}
          onClick={() => setSidebarOpen(v => !v)}>
          {sidebarOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
        <div className="hidden h-6 w-px bg-[#e5eaf0] sm:block" />
        <img src="/logo-bvrm.jpg" alt="Logo BVRM Investissement" width={36} height={36} className="h-9 w-9 rounded-lg ring-1 ring-[#0a2f5c]/10 sm:hidden" />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold leading-tight text-[#0a2f5c]">BVRM <span className="font-normal text-slate-400">· Back-office</span></p>
          <p className="truncate text-[11px] text-slate-400">Dashboard / {currentLabel}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <div className="relative">
            <button
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#e5eaf0] text-[#0a2f5c] transition hover:bg-slate-50"
              aria-label={`Notifications : ${pending.length} demande(s) en attente`}
              aria-expanded={openMenu === 'bell'}
              onClick={() => setOpenMenu(m => m === 'bell' ? 'none' : 'bell')}>
              <Bell size={18} />
              {pending.length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#c9a227] px-1 text-[10px] font-bold leading-none text-[#102f52]">
                  {pending.length}
                </span>
              )}
            </button>
            {openMenu === 'bell' && (
              <>
                <button className="fixed inset-0 z-40 cursor-default" aria-label="Fermer les notifications" onClick={() => setOpenMenu('none')} />
                <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-[320px] overflow-hidden rounded-2xl border border-[#e5eaf0] bg-white shadow-[0_18px_45px_#0a2f5c26]">
                  <div className="flex items-center justify-between border-b border-[#eef2f7] px-4 py-3">
                    <p className="text-xs font-bold uppercase tracking-[1.1px] text-[#77818f]">Notifications</p>
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 ring-1 ring-amber-200/70">{pending.length} en attente</span>
                  </div>
                  <ul className="max-h-[280px] overflow-y-auto">
                    {pending.slice(0, 5).map(r => (
                      <li key={r.id} className="flex items-start gap-3 border-b border-[#f4f7fa] px-4 py-3 last:border-0">
                        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                          {r.kind === 'deposit' ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#0a2f5c]">{kindLabel(r)} · {r.amount ? `${fmt(Number(r.amount))} FCFA` : '—'}</p>
                          <p className="truncate text-[11px] text-slate-500">{r.first_name} {r.last_name}</p>
                          {r.serial_code && <code className="text-[10px] font-semibold tracking-wide text-[#a4862a]">{r.serial_code}</code>}
                        </div>
                      </li>
                    ))}
                    {!pending.length && (
                      <li className="px-4 py-8 text-center text-xs text-slate-400">Aucune demande en attente. Tout est à jour.</li>
                    )}
                  </ul>
                  <button
                    className="w-full border-t border-[#eef2f7] bg-[#f8fafc] px-4 py-3 text-xs font-bold text-[#0a2f5c] transition hover:bg-[#f1f5f9]"
                    onClick={() => { setFilters({ ...emptyFilters, status: 'pending' }); goTo('transactions'); }}>
                    Traiter les demandes
                  </button>
                </div>
              </>
            )}
          </div>
          <div className="hidden h-6 w-px bg-[#e5eaf0] sm:block" />
          <div className="relative">
            <button
              className="flex items-center gap-2.5 rounded-xl border border-[#e5eaf0] py-1.5 pl-1.5 pr-3 transition hover:bg-slate-50"
              aria-expanded={openMenu === 'user'}
              onClick={() => setOpenMenu(m => m === 'user' ? 'none' : 'user')}>
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[linear-gradient(160deg,#0a2f5c,#0d3a68)] text-xs font-bold text-[#dbb942]">
                {email.charAt(0).toUpperCase()}
              </span>
              <span className="hidden max-w-[180px] truncate text-xs font-semibold text-[#0a2f5c] sm:block">{email}</span>
            </button>
            {openMenu === 'user' && (
              <>
                <button className="fixed inset-0 z-40 cursor-default" aria-label="Fermer le menu utilisateur" onClick={() => setOpenMenu('none')} />
                <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-[260px] overflow-hidden rounded-2xl border border-[#e5eaf0] bg-white shadow-[0_18px_45px_#0a2f5c26]">
                  <div className="border-b border-[#eef2f7] px-4 py-3">
                    <p className="break-all text-xs font-bold text-[#0a2f5c]">{email}</p>
                    <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-[#c9a227]/15 px-2.5 py-1 text-[10px] font-bold text-[#a4862a] ring-1 ring-[#c9a227]/40">Administrateur</span>
                  </div>
                  <button disabled={busy} onClick={() => post({ action: 'logout' })}
                    className="flex w-full items-center gap-2.5 px-4 py-3 text-left text-xs font-semibold text-slate-600 transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50">
                    <LogOut size={15} /> Se déconnecter
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <aside
        className={`fixed bottom-0 left-0 top-16 z-40 flex w-[272px] flex-col overflow-y-auto bg-[linear-gradient(168deg,#061c38_0%,#0a2f5c_55%,#0d3a68_100%)] text-[#f0f4f8] shadow-[18px_0_45px_#0a2f5c1a] transition-transform duration-300 ease-out ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
        aria-label="Navigation du back-office"
        inert={!sidebarOpen}>
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
          <img src="/logo-bvrm.jpg" alt="" width={40} height={40} className="h-10 w-10 rounded-xl ring-1 ring-white/20" />
          <div>
            <p className="text-sm font-bold leading-tight">BVRM Investissement</p>
            <p className="text-[10px] font-bold uppercase tracking-[1.6px] text-[#c9a227]">Back-office</p>
          </div>
        </div>
        <div className="border-b border-white/10 px-5 py-4">
          <p className="text-[10px] font-bold uppercase tracking-[1.4px] text-[#91a7be]">Connecté</p>
          <p className="mt-1 break-all text-xs font-semibold">{email}</p>
          <span className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#c9a227]/15 px-2.5 py-1 text-[10px] font-bold text-[#dbb942] ring-1 ring-[#c9a227]/40">Administrateur</span>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3 py-4" aria-label="Sections du back-office">
          <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[1.6px] text-[#6d87a6]">Dashboard</p>
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = id === section;
            return (
              <button key={id}
                className={`relative flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition-colors duration-200 ${active ? 'bg-white/[0.08] text-white' : 'text-[#c8d6e5] hover:bg-white/[0.05] hover:text-white'}`}
                onClick={() => goTo(id)} aria-current={active ? 'page' : undefined}>
                {active && <span className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-[#c9a227]" />}
                <Icon size={17} className={active ? 'text-[#dbb942]' : 'text-[#91a7be]'} />
                <span className="flex-1">{label}</span>
                {id === 'transactions' && pending.length > 0 && (
                  <span className="rounded-full bg-[#c9a227] px-2 py-0.5 text-[10px] font-bold leading-none text-[#102f52]">{pending.length}</span>
                )}
              </button>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-3">
          <button disabled={busy} onClick={() => post({ action: 'logout' })}
            className="flex w-full items-center gap-3 rounded-xl border border-white/15 px-3.5 py-2.5 text-[11px] font-bold text-[#c8d6e5] transition-colors duration-200 hover:bg-white/[0.06] hover:text-white disabled:opacity-50">
            <LogOut size={15} /> Se déconnecter
          </button>
        </div>
      </aside>

      {sidebarOpen && (
        <button className="fixed inset-0 top-16 z-30 cursor-default bg-[#0a2f5c]/45 backdrop-blur-[2px] lg:hidden" aria-label="Fermer la barre latérale" onClick={() => setSidebarOpen(false)} />
      )}

      <div className={`flex min-h-screen flex-col bg-[#f6f8fb] pt-16 transition-[padding] duration-300 ease-out ${sidebarOpen ? sidebarWidth : 'lg:pl-0'}`}>
        <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 sm:px-6">
          {message && (
            <p role="status" aria-live="polite"
              className={`mb-5 rounded-xl px-4 py-3 text-sm ${messageType === 'error' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
              {message}
            </p>
          )}

          {section === 'overview' && (() => {
            const stats = [
              { label: 'Demandes en attente', value: String(pending.length), icon: Clock, tone: 'bg-amber-50 text-amber-600' },
              { label: 'Dépôts enregistrés', value: String(depositsCount), icon: ArrowDownLeft, tone: 'bg-[#0a2f5c]/5 text-[#0a2f5c]' },
              { label: 'Retraits demandés', value: String(withdrawalsCount), icon: ArrowUpRight, tone: 'bg-sky-50 text-sky-600' },
              { label: 'Total crédité', value: `${fmt(creditedTotal)} F`, icon: CircleDollarSign, tone: 'bg-emerald-50 text-emerald-600' },
              { label: 'Montant en attente', value: `${fmt(pendingTotal)} F`, icon: Hourglass, tone: 'bg-violet-50 text-violet-600' },
              { label: 'Dépôts d’activation', value: String(activationsCount), icon: BadgeCheck, tone: 'bg-[#c9a227]/10 text-[#a4862a]' },
            ];
            return <>
              <section className={`${panelClass} p-6`}>
                <small className="mb-2 block text-[9px] font-bold uppercase tracking-[1.6px] text-[#a4862a]">Console d’administration</small>
                <h2 className="text-[26px] font-bold text-[#0a2f5c]">Vue d’ensemble</h2>
                <p className="mt-1 text-sm text-slate-500">Activité des dépôts et retraits des investisseurs, en temps réel.</p>
              </section>
              <div className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
                {stats.map(({ label, value, icon: Icon, tone }) => (
                  <div key={label} className="flex items-center gap-3.5 rounded-2xl border border-[#e5eaf0] bg-white p-4 shadow-[0_4px_25px_#0a2f5c08]">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50"><Icon size={18} className={tone} /></span>
                    <div className="min-w-0">
                      <small className="block text-[10px] font-bold uppercase tracking-[1.1px] text-[#77818f]">{label}</small>
                      <b className="text-[19px] leading-tight text-[#0a2f5c] tabular-nums">{value}</b>
                    </div>
                  </div>
                ))}
              </div>
              <section className={`${panelClass} mt-5 p-6`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-base font-bold text-[#0a2f5c]">Dernières demandes</h3>
                  <button
                    className="rounded-xl border border-[#e5eaf0] px-3.5 py-2 text-xs font-semibold text-[#0a2f5c] transition hover:bg-slate-50"
                    onClick={() => goTo('transactions')}>
                    Tout consulter
                  </button>
                </div>
                <ul className="mt-3">
                  {requests.slice(0, 5).map(r => (
                    <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[#f1f5f9] py-3 text-xs last:border-0">
                      <code className="rounded-md bg-[#f1f5f9] px-2 py-1 font-semibold tracking-wide text-[#0a2f5c]">{r.serial_code ?? '—'}</code>
                      <b className="text-[#0a2f5c]">{r.first_name} {r.last_name}</b>
                      <span className="text-slate-500">{kindLabel(r)} · {r.amount ? `${fmt(Number(r.amount))} FCFA` : '—'}</span>
                      <span className={`ml-auto rounded-full px-2.5 py-1 text-[10px] font-bold ${statusPill[r.status] ?? 'bg-slate-100 text-slate-500'}`}>{statusLabel[r.status] ?? r.status}</span>
                    </li>
                  ))}
                  {!requests.length && <li className="py-6 text-center text-xs text-slate-400">Aucune demande enregistrée.</li>}
                </ul>
              </section>
            </>;
          })()}

          {section === 'transactions' && (
            <section className={panelClass}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef2f7] px-6 py-5">
                <div>
                  <small className="mb-1 block text-[9px] font-bold uppercase tracking-[1.6px] text-[#a4862a]">Dashboard</small>
                  <h2 className="text-[22px] font-bold text-[#0a2f5c]">Dépôts et retraits</h2>
                </div>
                <span className="rounded-full bg-[#0a2f5c]/5 px-3 py-1.5 text-[11px] font-bold text-[#0a2f5c]">
                  {visible.length} résultat{visible.length > 1 ? 's' : ''} sur {requests.length}
                </span>
              </div>
              <div className="grid gap-3 px-6 py-5 sm:grid-cols-2 lg:grid-cols-5">
                <label className="relative block sm:col-span-2 lg:col-span-2">
                  <span className="sr-only">Rechercher par numéro de série ou nom d’investisseur</span>
                  <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={filters.query}
                    onChange={e => setFilter('query', e.target.value)}
                    placeholder="N° de série, nom ou e-mail de l’investisseur…"
                    className={`${controlClass} pl-9 placeholder:font-normal placeholder:text-slate-400`} />
                </label>
                <label className="block">
                  <span className="sr-only">Type d’opération</span>
                  <select value={filters.kind} onChange={e => setFilter('kind', e.target.value)} className={controlClass}>
                    <option value="all">Type : tous</option>
                    <option value="deposit">Dépôts</option>
                    <option value="withdrawal">Retraits</option>
                  </select>
                </label>
                <label className="block">
                  <span className="sr-only">Canal</span>
                  <select value={filters.channel} onChange={e => setFilter('channel', e.target.value)} className={controlClass}>
                    <option value="all">Canal : tous</option>
                    <option value="mobile_money">Mobile Money</option>
                    <option value="bank">Virement bancaire</option>
                  </select>
                </label>
                <label className="block">
                  <span className="sr-only">Statut</span>
                  <select value={filters.status} onChange={e => setFilter('status', e.target.value)} className={controlClass}>
                    <option value="all">Statut : tous</option>
                    {Object.entries(statusLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </label>
                <label className="block sm:col-span-2 lg:col-span-2">
                  <span className="sr-only">Date de la demande</span>
                  <input type="date" value={filters.date} onChange={e => setFilter('date', e.target.value)} className={controlClass} />
                </label>
                <div className="sm:col-span-2 lg:col-span-3">
                  {filtersActive && (
                    <button
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#e5eaf0] px-3.5 py-2.5 text-xs font-semibold text-slate-500 transition hover:bg-slate-50 sm:w-auto"
                      onClick={() => setFilters(emptyFilters)}>
                      <RotateCcw size={14} /> Réinitialiser les filtres
                    </button>
                  )}
                </div>
              </div>
              <div className="overflow-x-auto px-3 pb-4">
                <table className="w-full min-w-[1040px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="text-[10px] uppercase tracking-[1.1px] text-[#77818f]">
                      <th scope="col" className="px-3 py-3 font-bold">N° de série</th>
                      <th scope="col" className="px-3 py-3 font-bold">Investisseur</th>
                      <th scope="col" className="px-3 py-3 font-bold">Type</th>
                      <th scope="col" className="px-3 py-3 font-bold">Canal</th>
                      <th scope="col" className="px-3 py-3 text-right font-bold">Montant</th>
                      <th scope="col" className="px-3 py-3 font-bold">Statut</th>
                      <th scope="col" className="px-3 py-3 font-bold">Demande</th>
                      <th scope="col" className="px-3 py-3 font-bold">Crédité le</th>
                      <th scope="col" className="px-3 py-3 text-right font-bold">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(r => (
                      <tr key={r.id} className="border-t border-[#f1f5f9] transition-colors hover:bg-[#f8fafc]">
                        <td className="px-3 py-4">
                          <code className="rounded-md bg-[#f1f5f9] px-2 py-1 text-xs font-semibold tracking-wide text-[#0a2f5c]">{r.serial_code ?? '—'}</code>
                        </td>
                        <td className="px-3 py-4">
                          <p className="text-xs font-bold text-[#0a2f5c]">{r.first_name} {r.last_name}</p>
                          <p className="mt-0.5 text-[11px] text-slate-400">{r.contact_email ?? '—'}</p>
                        </td>
                        <td className="px-3 py-4 text-xs font-semibold text-slate-600">{kindLabel(r)}</td>
                        <td className="px-3 py-4 text-xs text-slate-600">{channelLabel(r.channel)}</td>
                        <td className="px-3 py-4 text-right text-xs font-bold text-[#0a2f5c] tabular-nums">{r.amount ? `${fmt(Number(r.amount))} FCFA` : '—'}</td>
                        <td className="px-3 py-4">
                          <span className={`inline-block rounded-full px-2.5 py-1 text-[10px] font-bold ${statusPill[r.status] ?? 'bg-slate-100 text-slate-500'}`}>{statusLabel[r.status] ?? r.status}</span>
                        </td>
                        <td className="px-3 py-4 text-[11px] text-slate-500">{date(r.created_at)}</td>
                        <td className="px-3 py-4 text-[11px] text-slate-500">{r.credited_at ? date(r.credited_at) : '—'}</td>
                        <td className="px-3 py-4">
                          {r.kind === 'deposit' && r.status === 'pending' ? (
                            <div className="flex justify-end gap-2">
                              <button disabled={busy} onClick={() => post({ action: 'credit', id: r.id }, 'Dépôt crédité : le client est notifié par e-mail.')}
                                className={`${actionBase} bg-emerald-600 text-white hover:bg-emerald-700`}>
                                <CircleDollarSign size={14} /> Créditer
                              </button>
                              <button disabled={busy} onClick={() => post({ action: 'reject', id: r.id }, 'Dépôt refusé.')}
                                className={`${actionBase} border border-rose-200 text-rose-600 hover:bg-rose-50`}>
                                <Ban size={14} /> Refuser
                              </button>
                            </div>
                          ) : <p className="text-right text-slate-300">—</p>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!visible.length && (
                  <div className="flex flex-col items-center gap-2 py-14 text-center">
                    <Inbox size={28} className="text-slate-300" />
                    <p className="text-sm text-slate-500">
                      {requests.length ? 'Aucun résultat pour ces critères.' : 'Aucune demande de dépôt ou de retrait enregistrée.'}
                    </p>
                    {filtersActive && (
                      <button className="text-xs font-bold text-[#0a2f5c] underline underline-offset-4" onClick={() => setFilters(emptyFilters)}>
                        Réinitialiser les filtres
                      </button>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}
        </main>
        <footer className="py-6 text-center text-xs text-slate-400">BVRM Investissement — console d’administration</footer>
      </div>
    </>
  );
}
