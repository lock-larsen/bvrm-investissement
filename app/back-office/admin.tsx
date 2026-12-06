'use client';

import { useCallback, useEffect, useState, type ComponentType, type CSSProperties, type FormEvent } from 'react';
import {
  ArrowDownLeft, ArrowUpRight, BadgeCheck, Ban, Bell, CircleDollarSign, Clock,
  ChevronRight, Hourglass, Inbox, LayoutDashboard, LogOut, Menu, RotateCcw,
  Search, ShieldCheck, Wallet, X,
} from 'lucide-react';
import { fmt, indices, stocks, variation } from '../data';
import { Button } from '../../components/ui/button';

type Request = {
  id: string; kind: string; amount: string | null; channel: string | null;
  provider_name: string | null;
  serial_code: string | null; is_activation: boolean; status: string;
  created_at: string; credited_at: string | null; contact_email: string | null;
  first_name: string; last_name: string;
};
type KycCase = {
  user_id: string; first_name: string; last_name: string; contact_email: string | null;
  status: string; submitted_at: string | null; decided_at: string | null; document_count: number;
};
type SectionId = 'overview' | 'transactions' | 'kyc';
type Filters = { query: string; kind: string; channel: string; status: string; date: string };
const emptyFilters: Filters = { query: '', kind: 'all', channel: 'all', status: 'all', date: '' };
const navItems: { id: SectionId; label: string; icon: ComponentType<{ size?: number | string; className?: string }> }[] = [
  { id: 'overview', label: 'Vue d’ensemble', icon: LayoutDashboard },
  { id: 'transactions', label: 'Dépôts et retraits', icon: Wallet },
  { id: 'kyc', label: 'Validation KYC', icon: ShieldCheck },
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
const statusBarColor: Record<string, string> = {
  pending: 'bg-amber-400', processing: 'bg-sky-500', completed: 'bg-emerald-500',
  rejected: 'bg-rose-500', cancelled: 'bg-slate-300',
};
const kycStatusLabel: Record<string, string> = {
  submitted: 'À examiner', approved: 'Validé', rejected: 'Refusé',
};
const kycPill: Record<string, string> = {
  submitted: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/70',
  approved: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70',
  rejected: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200/70',
};
const date = (value: string) => new Date(value).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
const initials = (first: string, last: string) => `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none transition focus:border-[#0a2f5c] focus:ring-2 focus:ring-[#0a2f5c]/15';
const controlClass = 'w-full rounded-xl border border-[#e5eaf0] bg-white px-3 py-2.5 text-xs font-semibold text-[#0a2f5c] outline-none transition focus:border-[#0a2f5c] focus:ring-2 focus:ring-[#0a2f5c]/15';
const panelClass = 'rounded-xl border border-[#e5eaf0] bg-white shadow-[0_4px_25px_#0a2f5c03]';
const actionBase = 'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';
const avatarClass = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(160deg,#0a2f5c,#0d3a68)] text-[10px] font-bold text-[#dbb942]';
const sidebarWidth = 'lg:pl-[272px]';
const donutC = 2 * Math.PI * 40;

export default function Admin() {
  const [state, setState] = useState<'loading' | 'login' | 'ready'>('loading');
  const [email, setEmail] = useState('');
  const [requests, setRequests] = useState<Request[]>([]);
  const [kycCases, setKycCases] = useState<KycCase[]>([]);
  const [section, setSection] = useState<SectionId>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [openMenu, setOpenMenu] = useState<'none' | 'bell' | 'user'>('none');
  const [time, setTime] = useState('');
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [kycFilters, setKycFilters] = useState({ query: '', status: 'all' });
  const [highlightId, setHighlightId] = useState('');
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
    setKycCases(data.kycCases ?? []);
    setState('ready');
  }, []);

  useEffect(() => { load().catch(() => setState('login')); }, [load]);

  useEffect(() => {
    const clock = () => setTime(new Date().toLocaleTimeString('fr-FR', { timeZone: 'Africa/Abidjan' }));
    clock();
    const id = setInterval(clock, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!highlightId) return;
    document.getElementById(`op-${highlightId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const timer = setTimeout(() => setHighlightId(''), 4000);
    return () => clearTimeout(timer);
  }, [highlightId, section]);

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

  const openRequest = (id: string) => {
    setFilters(emptyFilters);
    setHighlightId(id);
    goTo('transactions');
  };

  const pending = requests.filter(r => r.status === 'pending');
  const kycPending = kycCases.filter(k => k.status === 'submitted');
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
  const kycQuery = kycFilters.query.trim().toLowerCase();
  const kycVisible = kycCases.filter(k => {
    if (kycFilters.status !== 'all' && k.status !== kycFilters.status) return false;
    if (kycQuery && !`${k.first_name} ${k.last_name} ${k.contact_email ?? ''}`.toLowerCase().includes(kycQuery)) return false;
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

  const creditedTotal = requests
    .filter(r => r.kind === 'deposit' && r.status === 'completed')
    .reduce((sum, r) => sum + Number(r.amount ?? 0), 0);
  const pendingTotal = pending.reduce((sum, r) => sum + Number(r.amount ?? 0), 0);
  const depositsCount = requests.filter(r => r.kind === 'deposit').length;
  const withdrawalsCount = requests.filter(r => r.kind === 'withdrawal').length;
  const activationsCount = requests.filter(r => r.kind === 'deposit' && r.is_activation).length;

  const now = new Date();
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - (6 - i));
    return {
      key: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''),
      deposit: 0, withdrawal: 0,
    };
  });
  const byDay = new Map(days.map(d => [d.key, d]));
  requests.forEach(r => {
    const day = byDay.get(r.created_at.slice(0, 10));
    if (!day || r.kind === 'certificate') return;
    if (r.kind === 'deposit') day.deposit += Number(r.amount ?? 0);
    else day.withdrawal += Number(r.amount ?? 0);
  });
  const maxDay = Math.max(1, ...days.map(d => Math.max(d.deposit, d.withdrawal)));
  const weekActive = days.some(d => d.deposit > 0 || d.withdrawal > 0);

  const mobileMoneyCount = requests.filter(r => r.channel === 'mobile_money').length;
  const bankCount = requests.filter(r => r.channel === 'bank').length;
  const channelTotal = mobileMoneyCount + bankCount;

  const statusCounts = Object.keys(statusLabel).map(key => ({
    key, label: statusLabel[key], count: requests.filter(r => r.status === key).length,
  }));

  return (
    <>
      <div className="sticky top-0 z-40 flex h-[43px] items-center overflow-hidden border-b border-[#ffffff15] bg-[#08284d] text-[10px] text-white max-[760px]:h-9">
        <div className="z-[2] flex items-center gap-2 whitespace-nowrap border-r border-[#ffffff20] bg-[#08284d] px-[22px] [font-variant-numeric:tabular-nums] max-[760px]:gap-[5px] max-[760px]:px-3 max-[760px]:text-[9px]">
          <span className="inline-block size-[5px] rounded-full bg-[#2dd17b] shadow-[0_0_7px_#2dd17b50]" />
          {time || '--:--:--'} <small className="text-[8px] text-[#8299b1] max-[760px]:hidden">ABIDJAN</small>
        </div>
        <div className="flex h-full flex-1 items-center overflow-hidden">
          <div className="flex w-max animate-marquee">
            {[0, 1].map(copy => (
              <div className="flex shrink-0 items-center gap-[35px] pr-[35px] max-[760px]:gap-6" key={copy}>
                {indices.map(s => (
                  <span key={s.code} className="flex items-center gap-2.5 whitespace-nowrap max-[760px]:text-[9px]">
                    <b className="text-[10px] max-[760px]:text-[9px]">{s.name}</b> {fmt(s.price)} <em className="not-italic text-[#53db94]">{variation(s.change)}</em>
                  </span>
                ))}
                {stocks.map(s => (
                  <span key={s.code} className="flex items-center gap-2.5 whitespace-nowrap max-[760px]:text-[9px]">
                    <b className="text-[10px] max-[760px]:text-[9px]">{s.code}</b> {fmt(s.price)}{' '}
                    <em className={`not-italic ${s.change < 0 ? 'text-[#ff6e79]' : s.change === 0 ? '' : 'text-[#53db94]'}`}>{variation(s.change)}</em>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <header className="fixed inset-x-0 top-[43px] z-50 h-[88px] border-b border-[#edf0f4] bg-white max-[760px]:top-9 max-[760px]:h-[70px]">
        <div className="mx-auto flex h-full max-w-[1240px] items-center gap-9 px-[28px] max-[1250px]:gap-6 max-[1000px]:gap-5 max-[760px]:gap-2.5 max-[760px]:px-5">
          <button
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#0a2f5c] transition hover:bg-[#f1f5f9]"
            aria-label={sidebarOpen ? 'Masquer la barre latérale' : 'Afficher la barre latérale'}
            aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen(v => !v)}>
            {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="flex items-center gap-2.5 text-left text-[29px] font-[850] leading-none tracking-[2px] text-[#0a2f5c] max-[1000px]:text-2xl max-[760px]:gap-2 max-[760px]:text-[20px]" suppressHydrationWarning>
            <img className="block size-16 shrink-0 rounded-full object-contain max-[760px]:size-12" src="/logo-bvrm.jpg" alt="Logo BVRM Investissement" width={64} height={64} />
            <span>BVRM<small className="mt-[7px] block text-[8px] tracking-[2.3px]">INVESTISSEMENT</small></span>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <div className="relative">
              <button
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#0a2f5c] transition hover:bg-[#f1f5f9]"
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
                        <li key={r.id}>
                          <button className="flex w-full items-start gap-3 border-b border-[#f4f7fa] px-4 py-3 text-left transition hover:bg-[#f8fafc]" onClick={() => openRequest(r.id)}>
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                              {r.kind === 'deposit' ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-xs font-bold text-[#0a2f5c]">{kindLabel(r)} · {r.amount ? `${fmt(Number(r.amount))} FCFA` : '—'}</span>
                              <span className="block truncate text-[11px] text-slate-500">{r.first_name} {r.last_name}</span>
                              {r.serial_code && <code className="text-[10px] font-semibold tracking-wide text-[#a4862a]">{r.serial_code}</code>}
                            </span>
                          </button>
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
                className="flex items-center gap-2.5 rounded-lg py-1.5 pl-1.5 pr-3 transition hover:bg-[#f1f5f9]"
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
            <Button className="gap-3.5 px-[17px] py-3" disabled={busy} onClick={() => post({ action: 'logout' })} suppressHydrationWarning>
              Se déconnecter <LogOut size={15} />
            </Button>
          </div>
        </div>
      </header>

      <aside
        className={`fixed bottom-0 left-0 top-[131px] z-40 flex max-[760px]:top-[106px] flex-col w-[272px] overflow-y-auto bg-[linear-gradient(168deg,#061c38_0%,#0a2f5c_55%,#0d3a68_100%)] text-[#f0f4f8] shadow-[18px_0_45px_#0a2f5c1a] transition-transform duration-300 ease-out ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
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
          <p className="break-all text-xs font-semibold">{email}</p>
          <span className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#c9a227]/15 px-2.5 py-1 text-[10px] font-bold text-[#dbb942] ring-1 ring-[#c9a227]/40">Administrateur</span>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3 py-4" aria-label="Sections du back-office">
          <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[1.6px] text-[#6d87a6]">Dashboard</p>
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = id === section;
            const badge = id === 'transactions' ? pending.length : id === 'kyc' ? kycPending.length : 0;
            return (
              <button key={id}
                className={`relative flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold transition-colors duration-200 ${active ? 'bg-white/[0.08] text-white' : 'text-[#c8d6e5] hover:bg-white/[0.05] hover:text-white'}`}
                onClick={() => goTo(id)} aria-current={active ? 'page' : undefined}>
                {active && <span className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-[#c9a227]" />}
                <Icon size={17} className={active ? 'text-[#dbb942]' : 'text-[#91a7be]'} />
                <span className="flex-1">{label}</span>
                {badge > 0 && (
                  <span className="rounded-full bg-[#c9a227] px-2 py-0.5 text-[10px] font-bold leading-none text-[#102f52]">{badge}</span>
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
        <button className="fixed inset-0 top-[131px] z-30 cursor-default max-[760px]:top-[106px] bg-[#0a2f5c]/45 backdrop-blur-[2px] lg:hidden" aria-label="Fermer la barre latérale" onClick={() => setSidebarOpen(false)} />
      )}

      <div className={`flex min-h-[calc(100vh-131px)] flex-col bg-[#f6f8fb] pt-[88px] transition-[padding] duration-300 ease-out max-[760px]:min-h-[calc(100vh-106px)] max-[760px]:pt-[70px] ${sidebarOpen ? sidebarWidth : 'lg:pl-0'}`}>
        <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 sm:px-6">
          {message && (
            <p role="status" aria-live="polite"
              className={`mb-5 rounded-xl px-4 py-3 text-sm ${messageType === 'error' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
              {message}
            </p>
          )}

          {section === 'overview' && (() => {
            const stats = [
              {
                label: 'Total crédité', value: `${fmt(creditedTotal)} FCFA`, icon: CircleDollarSign,
                desc: 'Somme des dépôts confirmés et versés sur les comptes investisseurs.',
              },
              {
                label: 'Dépôts et retraits à traiter', value: String(pending.length), icon: Clock,
                desc: 'Demandes envoyées par les investisseurs qui attendent votre décision (crédit ou refus).',
              },
              {
                label: 'Dépôts reçus', value: String(depositsCount), icon: ArrowDownLeft,
                desc: 'Nombre total de demandes de dépôt depuis l’ouverture de la console, activation comprise.',
              },
              {
                label: 'Retraits demandés', value: String(withdrawalsCount), icon: ArrowUpRight,
                desc: 'Nombre total de demandes de retrait soumises par les investisseurs.',
              },
              {
                label: 'Montant en instance', value: `${fmt(pendingTotal)} FCFA`, icon: Hourglass,
                desc: 'Somme des demandes qui attendent encore une décision.',
              },
              {
                label: 'Dépôts d’activation', value: String(activationsCount), icon: BadgeCheck,
                desc: 'Premiers dépôts (100 000 FCFA minimum) qui ouvrent le compte investisseur.',
              },
            ];
            return <>
              <section className={`${panelClass} p-6`}>
                <small className="mb-3 block text-[8px] font-[750] tracking-[1.6px] text-[#a4862a] max-[760px]:mb-[11px] max-[760px]:text-[7px] max-[760px]:tracking-[1.3px]">Console d’administration</small>
                <h2 className="text-[26px] font-bold text-[#0a2f5c]">Vue d’ensemble</h2>
                <p className="mt-1 text-sm text-slate-500">Activité des dépôts, des retraits et des dossiers clients, en temps réel.</p>
              </section>
              <div className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4 max-[900px]:grid-cols-2">
                {stats.map(({ label, value, desc, icon: Icon }, i) => (
                  <div key={label} className="animate-bo-fade-up flex flex-col gap-[7px] rounded-xl border border-[#e5eaf0] bg-white p-[18px] shadow-[0_4px_25px_#0a2f5c03]" style={{ animationDelay: `${i * 60}ms` }}>
                    <div className="flex items-center justify-between gap-2">
                      <small className="text-[10px] font-bold uppercase tracking-[1.1px] text-[#77818f]">{label}</small>
                      <Icon size={16} className="shrink-0 text-[#c9a227]" />
                    </div>
                    <b className="text-[21px] leading-[1.2] text-[#0a2f5c] tabular-nums">{value}</b>
                    <p className="text-[10px] leading-snug text-slate-400">{desc}</p>
                  </div>
                ))}
              </div>

              <div className="mt-5 grid gap-4 lg:grid-cols-3">
                <section className={`${panelClass} p-6 lg:col-span-2`}>
                  <h3 className="text-base font-bold text-[#0a2f5c]">Flux des 7 derniers jours</h3>
                  <p className="mt-0.5 text-xs text-slate-400">Montants demandés en dépôt et en retrait, jour par jour.</p>
                  {weekActive ? (
                    <div className="mt-5">
                      <div className="flex h-40 items-end gap-2 border-b border-[#eef2f7] sm:gap-4">
                        {days.map((d, i) => (
                          <div key={d.key} className="flex h-full flex-1 items-end justify-center gap-1"
                            title={`${d.label} : dépôts ${fmt(d.deposit)} FCFA · retraits ${fmt(d.withdrawal)} FCFA`}>
                            <div className="animate-bo-rise origin-bottom w-2.5 rounded-t-md bg-[#0a2f5c] sm:w-3.5"
                              style={{ height: `${d.deposit > 0 ? Math.max((d.deposit / maxDay) * 100, 3) : 0}%`, animationDelay: `${i * 70}ms` }} />
                            <div className="animate-bo-rise origin-bottom w-2.5 rounded-t-md bg-[#c9a227] sm:w-3.5"
                              style={{ height: `${d.withdrawal > 0 ? Math.max((d.withdrawal / maxDay) * 100, 3) : 0}%`, animationDelay: `${i * 70 + 90}ms` }} />
                          </div>
                        ))}
                      </div>
                      <div className="mt-2 flex gap-2 sm:gap-4">
                        {days.map(d => <span key={d.key} className="flex-1 text-center text-[10px] font-semibold capitalize text-slate-400">{d.label}</span>)}
                      </div>
                      <div className="mt-4 flex flex-wrap items-center gap-4 text-[11px] font-semibold text-slate-500">
                        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#0a2f5c]" /> Dépôts demandés</span>
                        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#c9a227]" /> Retraits demandés</span>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-8 flex flex-col items-center gap-2 pb-6 text-center">
                      <Inbox size={26} className="text-slate-300" />
                      <p className="text-xs text-slate-400">Aucun mouvement enregistré sur les 7 derniers jours.</p>
                    </div>
                  )}
                </section>

                <section className={`${panelClass} p-6`}>
                  <h3 className="text-base font-bold text-[#0a2f5c]">Répartition par canal</h3>
                  <p className="mt-0.5 text-xs text-slate-400">Part des demandes selon le moyen de paiement choisi.</p>
                  {channelTotal > 0 ? (() => {
                    const mmShare = mobileMoneyCount / channelTotal;
                    return <div className="mt-4 flex items-center gap-5">
                      <svg viewBox="0 0 100 100" className="h-[130px] w-[130px] shrink-0 -rotate-90" role="img" aria-label={`Répartition par canal : ${mobileMoneyCount} Mobile Money, ${bankCount} virement bancaire`}>
                        <circle cx="50" cy="50" r="40" fill="none" stroke="#f1f5f9" strokeWidth="14" />
                        <circle className="animate-bo-ring" cx="50" cy="50" r="40" fill="none" stroke="#0a2f5c" strokeWidth="14"
                          strokeDasharray={`${mmShare * donutC} ${donutC}`} strokeDashoffset="0"
                          style={{ '--bo-from': `${donutC}px` } as CSSProperties} />
                        <circle className="animate-bo-ring" cx="50" cy="50" r="40" fill="none" stroke="#c9a227" strokeWidth="14"
                          strokeDasharray={`${(1 - mmShare) * donutC} ${donutC}`} strokeDashoffset={`${-mmShare * donutC}`}
                          style={{ '--bo-from': `${donutC}px`, animationDelay: '250ms' } as CSSProperties} />
                      </svg>
                      <ul className="min-w-0 flex-1 space-y-3 text-xs">
                        <li>
                          <p className="flex items-center gap-2 font-semibold text-[#0a2f5c]"><span className="h-2.5 w-2.5 rounded-sm bg-[#0a2f5c]" /> Mobile Money</p>
                          <p className="ml-[18px] text-slate-400 tabular-nums">{mobileMoneyCount} demande{mobileMoneyCount > 1 ? 's' : ''} · {Math.round(mmShare * 100)} %</p>
                        </li>
                        <li>
                          <p className="flex items-center gap-2 font-semibold text-[#0a2f5c]"><span className="h-2.5 w-2.5 rounded-sm bg-[#c9a227]" /> Virement bancaire</p>
                          <p className="ml-[18px] text-slate-400 tabular-nums">{bankCount} demande{bankCount > 1 ? 's' : ''} · {Math.round((1 - mmShare) * 100)} %</p>
                        </li>
                        <li className="border-t border-[#f1f5f9] pt-2.5 text-[11px] font-bold text-slate-500">{channelTotal} demande{channelTotal > 1 ? 's' : ''} au total</li>
                      </ul>
                    </div>;
                  })() : (
                    <div className="mt-8 flex flex-col items-center gap-2 pb-6 text-center">
                      <Inbox size={26} className="text-slate-300" />
                      <p className="text-xs text-slate-400">Aucune demande de paiement enregistrée.</p>
                    </div>
                  )}
                </section>
              </div>

              <section className={`${panelClass} mt-4 p-6`}>
                <h3 className="text-base font-bold text-[#0a2f5c]">Traitement des demandes</h3>
                <p className="mt-0.5 text-xs text-slate-400">Où en sont les dépôts et retraits, du dépôt de la demande à la décision finale.</p>
                {requests.length > 0 ? (
                  <ul className="mt-5 grid gap-x-8 gap-y-4 lg:grid-cols-2">
                    {statusCounts.map((s, i) => (
                      <li key={s.key}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#0a2f5c]">{s.label}</span>
                          <span className="font-bold text-slate-500 tabular-nums">{s.count} · {Math.round((s.count / requests.length) * 100)} %</span>
                        </div>
                        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#f1f5f9]">
                          <div className={`animate-bo-grow h-full rounded-full ${statusBarColor[s.key]}`}
                            style={{ width: `${Math.max((s.count / requests.length) * 100, s.count > 0 ? 2 : 0)}%`, animationDelay: `${i * 90}ms` }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-6 pb-2 text-center text-xs text-slate-400">Aucune demande enregistrée pour l’instant.</p>
                )}
              </section>

              <section className={`${panelClass} mt-4 p-6`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-[#0a2f5c]">Dernières demandes</h3>
                    <p className="mt-0.5 text-xs text-slate-400">Cliquez sur une ligne pour l’ouvrir et la surligner dans Dépôts et retraits.</p>
                  </div>
                  <button
                    className="rounded-xl border border-[#e5eaf0] px-3.5 py-2 text-xs font-semibold text-[#0a2f5c] transition hover:bg-slate-50"
                    onClick={() => goTo('transactions')}>
                    Tout consulter
                  </button>
                </div>
                <ul className="mt-3">
                  {requests.slice(0, 5).map(r => (
                    <li key={r.id}>
                      <button
                        className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border-b border-[#f1f5f9] px-2 py-3 text-left text-xs transition hover:bg-[#f8fafc] last:border-0"
                        onClick={() => openRequest(r.id)}
                        aria-label={`Ouvrir la demande ${r.serial_code ?? ''} de ${r.first_name} ${r.last_name}`}>
                        <span className={avatarClass}>{initials(r.first_name, r.last_name)}</span>
                        <b className="text-[#0a2f5c]">{r.first_name} {r.last_name}</b>
                        <code className="rounded-md bg-[#f1f5f9] px-2 py-1 font-semibold tracking-wide text-[#0a2f5c]">{r.serial_code ?? '—'}</code>
                        <span className="text-slate-500">{kindLabel(r)} · {r.amount ? `${fmt(Number(r.amount))} FCFA` : '—'}</span>
                        <span className={`ml-auto rounded-full px-2.5 py-1 text-[10px] font-bold ${statusPill[r.status] ?? 'bg-slate-100 text-slate-500'}`}>{statusLabel[r.status] ?? r.status}</span>
                        <ChevronRight size={14} className="text-slate-300" />
                      </button>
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
              <div className="flex flex-col gap-2.5 px-6 py-5 lg:flex-row lg:items-center lg:gap-2">
                <label className="relative block min-w-0 flex-1">
                  <span className="sr-only">Rechercher par numéro de série ou nom d’investisseur</span>
                  <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={filters.query}
                    onChange={e => setFilter('query', e.target.value)}
                    placeholder="N° de série, nom ou e-mail de l’investisseur…"
                    className={`${controlClass} pl-9 placeholder:font-normal placeholder:text-slate-400`} />
                </label>
                <label className="block lg:w-[138px] lg:shrink-0">
                  <span className="sr-only">Type d’opération</span>
                  <select value={filters.kind} onChange={e => setFilter('kind', e.target.value)} className={controlClass}>
                    <option value="all">Type : tous</option>
                    <option value="deposit">Dépôts</option>
                    <option value="withdrawal">Retraits</option>
                  </select>
                </label>
                <label className="block lg:w-[168px] lg:shrink-0">
                  <span className="sr-only">Canal</span>
                  <select value={filters.channel} onChange={e => setFilter('channel', e.target.value)} className={controlClass}>
                    <option value="all">Canal : tous</option>
                    <option value="mobile_money">Mobile Money</option>
                    <option value="bank">Virement bancaire</option>
                  </select>
                </label>
                <label className="block lg:w-[184px] lg:shrink-0">
                  <span className="sr-only">Statut</span>
                  <select value={filters.status} onChange={e => setFilter('status', e.target.value)} className={controlClass}>
                    <option value="all">Statut : tous</option>
                    {Object.entries(statusLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </label>
                <label className="block lg:w-[150px] lg:shrink-0">
                  <span className="sr-only">Date de la demande</span>
                  <input type="date" value={filters.date} onChange={e => setFilter('date', e.target.value)} className={controlClass} />
                </label>
                {filtersActive && (
                  <button
                    className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-[#e5eaf0] text-slate-500 transition hover:bg-slate-50"
                    title="Réinitialiser les filtres" aria-label="Réinitialiser les filtres"
                    onClick={() => setFilters(emptyFilters)}>
                    <RotateCcw size={15} />
                  </button>
                )}
              </div>
              <div className="overflow-x-auto border-t border-[#eef2f7]">
                <table className="w-full min-w-[1080px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="bg-[#0a2f5c] text-[10px] uppercase tracking-[1.1px] text-white">
                      <th scope="col" className="px-4 py-3.5 font-bold">N° de série</th>
                      <th scope="col" className="px-4 py-3.5 font-bold">Investisseur</th>
                      <th scope="col" className="px-4 py-3.5 font-bold">Type</th>
                      <th scope="col" className="px-4 py-3.5 font-bold">Canal</th>
                      <th scope="col" className="px-4 py-3.5 text-right font-bold">Montant</th>
                      <th scope="col" className="px-4 py-3.5 font-bold">Statut</th>
                      <th scope="col" className="px-4 py-3.5 font-bold">Demande</th>
                      <th scope="col" className="px-4 py-3.5 font-bold">Crédité le</th>
                      <th scope="col" className="px-4 py-3.5 text-right font-bold">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(r => (
                      <tr key={r.id} id={`op-${r.id}`}
                        className={`border-t border-[#f1f5f9] transition-colors odd:bg-[#f8fafc]/50 hover:bg-[#f1f5f9]/40 ${highlightId === r.id ? 'animate-bo-flash shadow-[inset_3px_0_0_#c9a227]' : ''}`}>
                        <td className="px-4 py-4">
                          <code className="rounded-md border border-[#e5eaf0] bg-white px-2 py-1 text-[11px] font-bold tracking-wider text-[#0a2f5c] shadow-sm">{r.serial_code ?? '—'}</code>
                        </td>
                        <td className="px-4 py-4">
                          <span className="flex items-center gap-2.5">
                            <span className={avatarClass}>{initials(r.first_name, r.last_name)}</span>
                            <span>
                              <span className="block text-xs font-bold text-[#0a2f5c]">{r.first_name} {r.last_name}</span>
                              <span className="block text-[11px] text-slate-400">{r.contact_email ?? '—'}</span>
                            </span>
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                            {r.kind === 'deposit'
                              ? <ArrowDownLeft size={14} className={r.is_activation ? 'text-[#a4862a]' : 'text-[#0a2f5c]'} />
                              : <ArrowUpRight size={14} className="text-sky-600" />}
                            {kindLabel(r)}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-xs text-slate-600">{channelLabel(r.channel)}{r.provider_name ? <span className="block text-[10px] text-slate-400">{r.provider_name}</span> : null}</td>
                        <td className="px-4 py-4 text-right text-xs font-bold text-[#0a2f5c] tabular-nums">{r.amount ? `${fmt(Number(r.amount))} FCFA` : '—'}</td>
                        <td className="px-4 py-4">
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${statusPill[r.status] ?? 'bg-slate-100 text-slate-500'}`}>
                            <span className="h-1.5 w-1.5 rounded-full bg-current" />{statusLabel[r.status] ?? r.status}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-[11px] text-slate-500">{date(r.created_at)}</td>
                        <td className="px-4 py-4 text-[11px] text-slate-500">{r.credited_at ? date(r.credited_at) : '—'}</td>
                        <td className="px-4 py-4">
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

          {section === 'kyc' && (
            <section className={panelClass}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef2f7] px-6 py-5">
                <div>
                  <small className="mb-1 block text-[9px] font-bold uppercase tracking-[1.6px] text-[#a4862a]">Dashboard</small>
                  <h2 className="text-[22px] font-bold text-[#0a2f5c]">Validation des dossiers clients</h2>
                  <p className="mt-0.5 text-xs text-slate-400">Vérifiez les pièces d’identité avant d’autoriser la créditure des dépôts.</p>
                </div>
                <span className={`rounded-full px-3 py-1.5 text-[11px] font-bold ${kycPending.length ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/70' : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70'}`}>
                  {kycPending.length} dossier{kycPending.length > 1 ? 's' : ''} à examiner
                </span>
              </div>
              <div className="flex flex-col gap-2.5 px-6 py-5 lg:flex-row lg:items-center lg:gap-2">
                <label className="relative block min-w-0 flex-1">
                  <span className="sr-only">Rechercher un client par nom ou e-mail</span>
                  <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={kycFilters.query}
                    onChange={e => setKycFilters(f => ({ ...f, query: e.target.value }))}
                    placeholder="Nom ou e-mail du client…"
                    className={`${controlClass} pl-9 placeholder:font-normal placeholder:text-slate-400`} />
                </label>
                <label className="block lg:w-[184px] lg:shrink-0">
                  <span className="sr-only">Statut du dossier</span>
                  <select value={kycFilters.status} onChange={e => setKycFilters(f => ({ ...f, status: e.target.value }))} className={controlClass}>
                    <option value="all">Statut : tous</option>
                    {Object.entries(kycStatusLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </label>
                {(kycFilters.query !== '' || kycFilters.status !== 'all') && (
                  <button
                    className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-[#e5eaf0] text-slate-500 transition hover:bg-slate-50"
                    title="Réinitialiser les filtres" aria-label="Réinitialiser les filtres"
                    onClick={() => setKycFilters({ query: '', status: 'all' })}>
                    <RotateCcw size={15} />
                  </button>
                )}
              </div>
              <div className="overflow-x-auto border-t border-[#eef2f7]">
                <table className="w-full min-w-[860px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="bg-[#0a2f5c] text-[10px] uppercase tracking-[1.1px] text-white">
                      <th scope="col" className="px-4 py-3.5 font-bold">Client</th>
                      <th scope="col" className="px-4 py-3.5 font-bold">Pièces déposées</th>
                      <th scope="col" className="px-4 py-3.5 font-bold">Statut du dossier</th>
                      <th scope="col" className="px-4 py-3.5 font-bold">Soumis le</th>
                      <th scope="col" className="px-4 py-3.5 font-bold">Décidé le</th>
                      <th scope="col" className="px-4 py-3.5 text-right font-bold">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {kycVisible.map(k => (
                      <tr key={k.user_id} className="border-t border-[#f1f5f9] transition-colors odd:bg-[#f8fafc]/50 hover:bg-[#f1f5f9]/40">
                        <td className="px-4 py-4">
                          <span className="flex items-center gap-2.5">
                            <span className={avatarClass}>{initials(k.first_name, k.last_name)}</span>
                            <span>
                              <span className="block text-xs font-bold text-[#0a2f5c]">{k.first_name} {k.last_name}</span>
                              <span className="block text-[11px] text-slate-400">{k.contact_email ?? 'E-mail non renseigné'}</span>
                            </span>
                          </span>
                        </td>
                        <td className="px-4 py-4 text-xs font-semibold text-slate-600 tabular-nums">{k.document_count} pièce{k.document_count > 1 ? 's' : ''}</td>
                        <td className="px-4 py-4">
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${kycPill[k.status] ?? 'bg-slate-100 text-slate-500'}`}>
                            <span className="h-1.5 w-1.5 rounded-full bg-current" />{kycStatusLabel[k.status] ?? k.status}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-[11px] text-slate-500">{k.submitted_at ? date(k.submitted_at) : '—'}</td>
                        <td className="px-4 py-4 text-[11px] text-slate-500">{k.decided_at ? date(k.decided_at) : '—'}</td>
                        <td className="px-4 py-4">
                          {k.status === 'submitted' ? (
                            <div className="flex justify-end gap-2">
                              <button disabled={busy} onClick={() => post({ action: 'kyc-decision', userId: k.user_id, decision: 'approved' }, 'Dossier validé : les dépôts de ce client peuvent être crédités.')}
                                className={`${actionBase} bg-emerald-600 text-white hover:bg-emerald-700`}>
                                <BadgeCheck size={14} /> Valider
                              </button>
                              <button disabled={busy} onClick={() => post({ action: 'kyc-decision', userId: k.user_id, decision: 'rejected' }, 'Dossier refusé : le client doit compléter ses pièces.')}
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
                {!kycVisible.length && (
                  <div className="flex flex-col items-center gap-2 py-14 text-center">
                    <ShieldCheck size={28} className="text-slate-300" />
                    <p className="text-sm text-slate-500">
                      {kycCases.length ? 'Aucun dossier ne correspond à ces critères.' : 'Aucun dossier client soumis pour le moment.'}
                    </p>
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
