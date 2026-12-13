'use client';

import { useCallback, useEffect, useRef, useState, type ComponentType, type CSSProperties, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowDownLeft, ArrowUpRight, ArrowLeft, ArrowRight, BadgeCheck, Ban, Bell, ChartNoAxesCombined,
  CircleDollarSign, Clock, ChevronRight, Eye, EyeOff, Hourglass, Inbox, KeyRound, Landmark,
  LayoutDashboard, LogOut, Menu, RotateCcw, Search, ShieldCheck, TrendingUp, UserPlus, UserRound,
  Users, Wallet, X,
} from 'lucide-react';
import { fmt, indices, stocks, variation } from '../data';
import { MarketCard, type MarketSnapshot, type MarketTab, type QuoteInput } from '../market-tables';
import { authRequest } from '../account-client';
import { countries, isStrongPassword } from '../../lib/onboarding';
import { RefreshButton } from '../../components/refresh-button';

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
type TradeOrder = {
  id: string; user_id: string; side: string; order_type: string; quantity: number;
  unit_price: string; gross: string; fee: string; status: string;
  created_at: string; closed_at: string | null;
  code: string; name: string; kind: string;
  coupon_rate: string | null; maturity_date: string | null;
  first_name: string; last_name: string;
};
type InvestorRow = {
  user_id: string; first_name: string; last_name: string; phone: string;
  country_code: string; created_at: string; activated_at: string | null;
  kyc_status: string | null; contact_email: string | null;
  cash_available: string; cash_reserved: string;
  order_count: number; portfolio_value: string;
};
type InvestorDetail = {
  profile: {
    user_id: string; first_name: string; last_name: string; full_name: string;
    phone: string; country_code: string; created_at: string;
    activated_at: string | null; kyc_status: string | null;
    submitted_at: string | null; decided_at: string | null;
    available: string | null; reserved: string | null; opened_at: string | null;
    contact_email: string | null; portfolio_value: string | null;
  };
  operations: Request[];
  holdings: {
    instrument_id: number; code: string; name: string; kind: string;
    available: number; reserved: number;
    coupon_rate: string | null; maturity_date: string | null;
    last_price: string | null; valuation: string | null;
  }[];
  orders: TradeOrder[];
};
type StaffAdmin = { email: string; full_name: string; phone: string | null; created_at: string };
type SectionId = 'overview' | 'transactions' | 'kyc' | 'orders' | 'market' | 'investors' | 'admins' | 'profile';
type Filters = { query: string; kind: string; channel: string; status: string; date: string };
const emptyFilters: Filters = { query: '', kind: 'all', channel: 'all', status: 'all', date: '' };
type OrderFilters = { query: string; side: string; kind: string; status: string };
const emptyOrderFilters: OrderFilters = { query: '', side: 'all', kind: 'all', status: 'all' };
const navItems: { id: SectionId; label: string; icon: ComponentType<{ size?: number | string; className?: string }> }[] = [
  { id: 'overview', label: 'Vue d’ensemble', icon: LayoutDashboard },
  { id: 'transactions', label: 'Dépôts et retraits', icon: Wallet },
  { id: 'kyc', label: 'Validation KYC', icon: ShieldCheck },
  { id: 'orders', label: 'Ordres', icon: TrendingUp },
  { id: 'market', label: 'Négociation', icon: ChartNoAxesCombined },
  { id: 'investors', label: 'Investisseurs', icon: Users },
  { id: 'admins', label: 'Administrateurs', icon: UserPlus },
  { id: 'profile', label: 'Mon profil', icon: UserRound },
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
const orderStatusLabel: Record<string, string> = {
  pending: 'En attente', executed: 'Exécuté', cancelled: 'Annulé',
};
const orderPill: Record<string, string> = {
  pending: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/70',
  executed: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70',
  cancelled: 'bg-slate-100 text-slate-500 ring-1 ring-slate-200',
};
const kindOfTitle = (kind: string) => kind === 'bond' ? 'Obligation' : 'Action';
const maturityLabel = (value: string | null) =>
  value ? new Date(value).toLocaleDateString('fr-FR', { dateStyle: 'long' }) : '—';
const countryName = (code: string) =>
  (countries as Record<string, string>)[code] ?? code;
const date = (value: string) => new Date(value).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
const initials = (first: string, last: string) => `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
const nameInitials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join('').toUpperCase();
const loginField = 'mt-2 block w-full rounded-lg border border-[#dde5ed] bg-white px-3.5 py-3 text-xs text-[#26374d] outline-none transition-colors placeholder:text-[#a6b2c1] focus:border-[#c9a227] focus:ring-2 focus:ring-[#c9a22729]';
const num = '[font-variant-numeric:tabular-nums]';
const controlClass = 'w-full rounded-xl border border-[#e5eaf0] bg-white px-3 py-2.5 text-xs font-semibold text-[#0a2f5c] outline-none transition focus:border-[#0a2f5c] focus:ring-2 focus:ring-[#0a2f5c]/15';
const panelClass = 'rounded-xl border border-[#e5eaf0] bg-white shadow-[0_4px_25px_#0a2f5c03]';
const actionBase = 'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';
const avatarClass = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(160deg,#0a2f5c,#0d3a68)] text-[10px] font-bold text-[#dbb942]';
const sidebarWidth = 'lg:pl-[272px]';
const donutC = 2 * Math.PI * 40;

let audioContext: AudioContext | null = null;
function unlockAudio() {
  try {
    audioContext ??= new AudioContext();
    if (audioContext.state === 'suspended') void audioContext.resume();
  } catch {
    audioContext = null;
  }
}
function playRequestAlert() {
  try {
    unlockAudio();
    if (!audioContext) return;
    const ctx = audioContext;
    const start = ctx.currentTime + 0.02;
    [659.25, 880, 1174.66].forEach((frequency, i) => {
      const at = start + i * 0.18;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.22, at + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
      oscillator.connect(gain).connect(ctx.destination);
      oscillator.start(at);
      oscillator.stop(at + 0.55);
    });
  } catch {
    audioContext = null;
  }
}

export default function Admin() {
  const [state, setState] = useState<'loading' | 'login' | 'ready'>('loading');
  const [email, setEmail] = useState('');
  const [requests, setRequests] = useState<Request[]>([]);
  const [kycCases, setKycCases] = useState<KycCase[]>([]);
  const [orders, setOrders] = useState<TradeOrder[]>([]);
  const [investors, setInvestors] = useState<InvestorRow[]>([]);
  const [investor, setInvestor] = useState<InvestorDetail | null>(null);
  const [investorLoading, setInvestorLoading] = useState(false);
  const [orderFilters, setOrderFilters] = useState<OrderFilters>(emptyOrderFilters);
  const [marketTab, setMarketTab] = useState<MarketTab>('Actions');
  const [marketData, setMarketData] = useState<MarketSnapshot | null>(null);
  const [investorQuery, setInvestorQuery] = useState('');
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
  const [refreshing, setRefreshing] = useState(false);
  const knownRequests = useRef<Set<string> | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [me, setMe] = useState<{ email: string; full_name: string; phone: string | null } | null>(null);
  const [admins, setAdmins] = useState<StaffAdmin[]>([]);
  const [loginMode, setLoginMode] = useState<'login' | 'forgot' | 'reset'>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [addAdminOpen, setAddAdminOpen] = useState(false);
  const [addAdminError, setAddAdminError] = useState('');

  useEffect(() => {
    if (section !== 'market') return;
    let actif = true;
    fetch('/api/marche', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : Promise.reject(Error('indisponible'))))
      .then(d => { if (actif) setMarketData(d); })
      .catch(() => null);
    return () => { actif = false; };
  }, [section]);
  const saveQuote = useCallback(async (input: QuoteInput) => {
    const r = await fetch('/api/back-office', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update-quote', ...input }),
    });
    const result = await r.json().catch(() => ({}));
    if (!r.ok) {
      const error = result?.error || 'Mise à jour impossible.';
      setMessageType('error');
      setMessage(error);
      throw Error(error);
    }
    setMessageType('ok');
    setMessage(`Cotation enregistrée dans la base : ${input.code}.`);
    // La variation est recalculée par la base (bvrm.instrument_last_quote) :
    // on relit l'instantané plutôt que de modifier localement.
    try {
      const m = await fetch('/api/marche', { cache: 'no-store' });
      if (!m.ok) throw Error('indisponible');
      setMarketData(await m.json());
    } catch {
      setMarketData(prev => {
        if (!prev) return prev;
        if (input.kind === 'index') return { ...prev, indices: prev.indices.map(i => i.code === input.code ? { ...i, price: input.price } : i) };
        if (input.kind === 'stock') return { ...prev, stocks: prev.stocks.map(s => s.code === input.code ? { ...s, price: input.price } : s) };
        return { ...prev, bonds: prev.bonds.map(b => b.code === input.code ? { ...b, price: input.price } : b) };
      });
    }
  }, []);
  const load = useCallback(async () => {
    const r = await fetch('/api/back-office', { cache: 'no-store' });
    if (r.status === 401) { setState('login'); return; }
    if (r.status === 403) {
      await authRequest('sign-out', {}).catch(() => null);
      setState('login');
      setLoginMode('login');
      setMessageType('error');
      setMessage('Ce compte n\u2019est pas administrateur du back-office.');
      return;
    }
    if (!r.ok) throw Error('Back-office temporairement indisponible.');
    const data = await r.json();
    setMe(data.me ?? null);
    setAdmins(data.admins ?? []);
    setEmail(data.me?.email ?? data.email ?? '');
    setRequests(data.requests);
    setKycCases(data.kycCases ?? []);
    setOrders(data.orders ?? []);
    setInvestors(data.investors ?? []);
    const degraded = !!data.degraded?.orders || !!data.degraded?.investors;
    const moneyRequests: Request[] = (data.requests ?? []).filter((req: Request) => req.kind === 'deposit' || req.kind === 'withdrawal');
    const ids = new Set(moneyRequests.map(req => req.id));
    const known = knownRequests.current;
    if (degraded) {
      setMessageType('error');
      setMessage(`Onglets Ordres et Investisseurs indisponibles : ${(data.degraded as { reason?: string })?.reason || 'erreur de lecture (voir /api/diagnostic?probe=back-office)'}`);
    } else if (!known) {
      const pendingNew = moneyRequests.filter(req => req.status === 'pending');
      if (pendingNew.length) playRequestAlert();
    } else {
      const fresh = moneyRequests.filter(req => !known.has(req.id));
      if (fresh.length) {
        playRequestAlert();
        setMessageType('ok');
        setMessage(`${fresh.length} nouvelle(s) demande(s) dépôt/retrait à traiter.`);
      }
    }
    knownRequests.current = ids;
    setState('ready');
  }, []);

  useEffect(() => { load().catch(() => setState('login')); }, [load]);

  useEffect(() => {
    const id = setInterval(() => { load().catch(() => null); }, 30000);
    return () => clearInterval(id);
  }, [load]);

  async function refresh() {
    if (refreshing) return;
    setRefreshing(true);
    try { await load(); }
    catch {
      setMessageType('error');
      setMessage('Back-office temporairement indisponible.');
    }
    finally { setRefreshing(false); }
  }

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

  async function post(data: Record<string, unknown>, confirmation = ''): Promise<boolean> {
    if (busy) return false;
    setBusy(true); setMessage('');
    try {
      const r = await fetch('/api/back-office', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
      });
      const result = await r.json().catch(() => ({}));
      if (!r.ok) throw Error(result?.error || 'Action indisponible.');
      if (confirmation) { setMessageType('ok'); setMessage(confirmation); }
      await load();
      return true;
    } catch (error) {
      setMessageType('error');
      setMessage(error instanceof Error ? error.message : 'Action indisponible.');
      return false;
    } finally { setBusy(false); }
  }

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    const password = String(values.get('password') ?? '');
    setBusy(true); setMessage('');
    try {
      if (loginMode === 'login') {
        unlockAudio();
        const result = await authRequest('sign-in/email', { email: loginEmail.trim(), password });
        if (!result.ok) {
          setMessageType('error');
          setMessage(result.status === 401 ? 'Adresse e-mail ou mot de passe incorrect.' : 'Connexion impossible. R\u00e9essayez dans un instant.');
          return;
        }
        await load();
      } else if (loginMode === 'forgot') {
        await authRequest('email-otp/request-password-reset', { email: loginEmail.trim() });
        setLoginMode('reset');
        setMessageType('ok');
        setMessage('Si un compte correspond \u00e0 cette adresse, un code de r\u00e9initialisation a \u00e9t\u00e9 envoy\u00e9.');
      } else {
        if (!isStrongPassword(password)) {
          setMessageType('error');
          setMessage('Le nouveau mot de passe doit contenir au moins 8 caract\u00e8res, une majuscule, une minuscule, un chiffre et un caract\u00e8re sp\u00e9cial.');
          return;
        }
        const otp = String(values.get('otp') ?? '');
        const result = await authRequest('email-otp/reset-password', { email: loginEmail.trim(), otp, password });
        if (!result.ok) {
          setMessageType('error');
          setMessage('R\u00e9initialisation impossible. V\u00e9rifiez le code ou demandez-en un nouveau.');
          return;
        }
        setLoginMode('login');
        setMessageType('ok');
        setMessage('Mot de passe r\u00e9initialis\u00e9. Connectez-vous.');
      }
    } catch {
      setMessageType('error');
      setMessage('Service temporairement indisponible. R\u00e9essayez dans un instant.');
    } finally { setBusy(false); }
  }

  async function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const v = new FormData(event.currentTarget);
    await post({ action: 'update-profile', full_name: v.get('full_name'), phone: v.get('phone') }, 'Profil mis \u00e0 jour.');
  }

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const v = new FormData(event.currentTarget);
    const currentPassword = String(v.get('currentPassword') ?? '');
    const newPassword = String(v.get('newPassword') ?? '');
    if (newPassword !== String(v.get('confirm') ?? '')) {
      setMessageType('error');
      setMessage('Le nouveau mot de passe et sa confirmation diff\u00e8rent.');
      return;
    }
    if (!isStrongPassword(newPassword)) {
      setMessageType('error');
      setMessage('Le nouveau mot de passe doit contenir au moins 8 caract\u00e8res, une majuscule, une minuscule, un chiffre et un caract\u00e8re sp\u00e9cial.');
      return;
    }
    setBusy(true); setMessage('');
    try {
      const result = await authRequest('change-password', { currentPassword, newPassword, revokeOtherSessions: true });
      if (!result.ok) throw Error('Mot de passe actuel incorrect ou changement impossible. R\u00e9essayez.');
      setMessageType('ok');
      setMessage('Mot de passe modifi\u00e9. Vos autres sessions ont \u00e9t\u00e9 ferm\u00e9es.');
      (event.target as HTMLFormElement).reset();
    } catch (error) {
      setMessageType('error');
      setMessage(error instanceof Error ? error.message : 'Changement de mot de passe impossible.');
    } finally { setBusy(false); }
  }

  async function submitCreateAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const v = new FormData(event.currentTarget);
    const email = String(v.get('email') ?? '').trim();
    const fullName = String(v.get('full_name') ?? '').trim();
    const phone = String(v.get('phone') ?? '').trim();
    const password = String(v.get('password') ?? '');
    setAddAdminError('');
    if (!isStrongPassword(password)) {
      setAddAdminError('Le mot de passe doit contenir au moins 8 caract\u00e8res, une majuscule, une minuscule, un chiffre et un caract\u00e8re sp\u00e9cial.');
      return;
    }
    setBusy(true);
    try {
      const r = await fetch('/api/back-office', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create-admin', email, full_name: fullName, phone, password }),
      });
      const result = await r.json().catch(() => ({}));
      if (!r.ok) throw Error(result?.error || 'Cr\u00e9ation impossible.');
      setAddAdminOpen(false);
      setMessageType('ok');
      setMessage('Administrateur cr\u00e9\u00e9 : son compte Neon Auth porte le r\u00f4le admin, avec les m\u00eames privil\u00e8ges que le v\u00f4tre.');
      await load();
    } catch (error) {
      setAddAdminError(error instanceof Error ? error.message : 'Cr\u00e9ation impossible.');
    } finally { setBusy(false); }
  }

  async function logout() {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const result = await authRequest('sign-out', {});
      if (!result.ok) throw Error('Déconnexion indisponible. Réessayez dans un instant.');
    } catch (error) {
      setBusy(false);
      setMessageType('error');
      setMessage(error instanceof Error ? error.message : 'Déconnexion indisponible.');
      return;
    }
    window.location.replace('/back-office');
  }

  const goTo = (target: SectionId) => {
    setSection(target);
    setOpenMenu('none');
    if (!window.matchMedia('(min-width: 1024px)').matches) setSidebarOpen(false);
  };

  const openInvestor = async (userId: string) => {
    setInvestor(null);
    setInvestorLoading(true);
    goTo('investors');
    try {
      const r = await fetch(`/api/back-office?investor=${userId}`, { cache: 'no-store' });
      if (!r.ok) throw Error('Détail investisseur indisponible.');
      setInvestor(await r.json());
    } catch {
      setMessageType('error');
      setMessage('Détail investisseur indisponible.');
      setSection('overview');
    } finally {
      setInvestorLoading(false);
    }
  };

  const closeInvestor = () => {
    setInvestor(null);
    setInvestorQuery('');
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
  const pendingOrders = orders.filter(o => o.status === 'pending');
  const orderQuery = orderFilters.query.trim().toLowerCase();
  const ordersVisible = orders.filter(o => {
    if (orderFilters.side !== 'all' && o.side !== orderFilters.side) return false;
    if (orderFilters.kind !== 'all' && o.kind !== orderFilters.kind) return false;
    if (orderFilters.status !== 'all' && o.status !== orderFilters.status) return false;
    if (orderQuery && !`${o.code} ${o.name} ${o.first_name} ${o.last_name}`.toLowerCase().includes(orderQuery)) return false;
    return true;
  });
  const orderFiltersActive = orderFilters.query !== '' || orderFilters.side !== 'all' || orderFilters.kind !== 'all' || orderFilters.status !== 'all';
  const setOrderFilter = (key: keyof OrderFilters, value: string) => setOrderFilters(f => ({ ...f, [key]: value }));
  const investorQueryLower = investorQuery.trim().toLowerCase();
  const investorsVisible = investors.filter(i => {
    if (investorQueryLower && !`${i.first_name} ${i.last_name} ${i.contact_email ?? ''} ${i.phone}`.toLowerCase().includes(investorQueryLower)) return false;
    return true;
  });

  if (state === 'loading') return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#f3f5f8] px-6" role="status">
      <img src="/logo-bvrm.jpg" alt="" className="size-12 animate-pulse rounded-full object-contain" />
      <p className="text-xs text-[#77818f]">Chargement du back-office…</p>
    </main>
  );

  if (state === 'login') return (
    <main className="flex min-h-screen items-center justify-center bg-[linear-gradient(180deg,#f6f8fb_0%,#eaeff5_100%)] px-4 py-10">
      <div className="grid w-full max-w-[880px] overflow-hidden rounded-2xl border border-[#e5eaf0] bg-white shadow-[0_30px_90px_-30px_#0a2f5c40] lg:grid-cols-[1.05fr_1fr]">
        <aside className="relative hidden flex-col justify-between overflow-hidden bg-[linear-gradient(160deg,#07234a_0%,#0a2f5c_60%,#0d4276_100%)] p-9 text-white lg:flex">
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(#ffffff05_1px,transparent_1px),linear-gradient(90deg,#ffffff05_1px,transparent_1px)] bg-[size:38px_38px]" />
          <div aria-hidden className="pointer-events-none absolute -right-24 -top-32 h-[320px] w-[320px] rotate-[25deg] rounded-[45%] border border-[#ffffff12]" />
          <div aria-hidden className="pointer-events-none absolute -bottom-40 -left-24 h-[300px] w-[300px] rounded-full bg-[#c9a22708]" />
          <div className="relative">
            <img src="/logo-bvrm.jpg" alt="Logo BVRM Investissement" className="size-14 rounded-2xl object-contain ring-1 ring-white/25" />
            <p className="mt-6 text-[9px] font-[750] uppercase tracking-[2px] text-[#e0c46c]">Console d’administration</p>
            <h1 className="mt-2 text-[26px] font-bold leading-[1.25] tracking-[-0.02em]">Back-office BVRM</h1>
            <p className="mt-3 max-w-[300px] text-xs leading-[1.8] text-[#b9c9dd]">Pilotez les dépôts, les retraits et les dossiers KYC des investisseurs depuis une console unique.</p>
          </div>
          <ul className="relative mt-8 flex flex-col gap-3.5 text-[11px] font-semibold text-[#c8d6e5]">
            <li className="flex items-center gap-2.5"><ShieldCheck size={15} className="shrink-0 text-[#c9a227]" /> Accès strictement réservé aux administrateurs.</li>
            <li className="flex items-center gap-2.5"><Clock size={15} className="shrink-0 text-[#c9a227]" /> Chaque connexion est consignée et horodatée.</li>
            <li className="flex items-center gap-2.5"><Bell size={15} className="shrink-0 text-[#c9a227]" /> Les demandes en attente sont notifiées en temps réel.</li>
          </ul>
          <p className="relative mt-8 text-[9px] font-bold uppercase tracking-[1.6px] text-[#6d87a6]">BVRM Investissement — sécurité</p>
        </aside>
        <section className="p-8 max-[760px]:p-6">
          <div className="mb-6 flex flex-col items-center gap-2.5 text-center lg:hidden">
            <img src="/logo-bvrm.jpg" alt="Logo BVRM Investissement" width={64} height={64} className="h-14 w-14 rounded-2xl object-contain shadow-md ring-1 ring-[#0a2f5c]/10" />
          </div>
          <span className="mb-2 block text-[9px] font-[750] uppercase tracking-[1.8px] text-[#a4862a]">Connexion sécurisée</span>
          <h2 className="text-[21px] font-bold tracking-[-0.02em] text-[#0a2f5c]">
            {loginMode === 'login' ? 'Espace administrateur' : 'Réinitialiser le mot de passe'}
          </h2>
          <p className="mt-1.5 text-xs leading-[1.7] text-[#77818f]">
            {loginMode === 'login'
              ? 'Identifiez-vous avec votre compte Neon Auth pour ouvrir la console.'
              : loginMode === 'forgot'
                ? 'Saisissez votre adresse : un code de réinitialisation vous sera envoyé par e-mail.'
                : 'Saisissez le code reçu par e-mail puis choisissez un nouveau mot de passe.'}
          </p>
          <form onSubmit={submitLogin} className="mt-7">
            <label className="block text-[10px] font-semibold uppercase tracking-[0.9px] text-[#5c6b7d]">
              Adresse e-mail
              <input name="email" type="email" required autoComplete="username" placeholder="admin@exemple.com"
                value={loginEmail} onChange={e => setLoginEmail(e.target.value)} className={loginField} />
            </label>
            {loginMode === 'reset' && (
              <label className="mt-4 block text-[10px] font-semibold uppercase tracking-[0.9px] text-[#5c6b7d]">
                Code reçu par e-mail
                <input name="otp" required pattern="[0-9]{6}" inputMode="numeric" maxLength={6} autoComplete="one-time-code" className={loginField} />
              </label>
            )}
            {loginMode !== 'forgot' && (
              <label className="mt-4 block text-[10px] font-semibold uppercase tracking-[0.9px] text-[#5c6b7d]">
                {loginMode === 'reset' ? 'Nouveau mot de passe' : 'Mot de passe'}
                <div className="relative mt-2 flex items-center">
                  <input name="password" type={showPassword ? 'text' : 'password'} required
                    minLength={loginMode === 'reset' ? 8 : undefined} maxLength={128}
                    autoComplete={loginMode === 'reset' ? 'new-password' : 'current-password'} className={`${loginField} pr-12`} />
                  <button
                    type="button"
                    className="absolute right-1.5 top-1/2 grid -translate-y-1/2 cursor-pointer place-items-center rounded-[5px] p-2 text-[#687789] transition-colors hover:bg-[#edf2f7] hover:text-[#0a2f5c] focus-ring"
                    onClick={() => setShowPassword(v => !v)}
                    aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}>
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
            )}
            <button type="submit" disabled={busy}
              className="mt-6 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0a2f5c] py-3 text-xs font-bold text-white shadow-[0_12px_30px_-12px_#0a2f5caa] transition-colors hover:bg-[#12457f] focus-ring disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? 'Patientez…' : loginMode === 'login' ? 'Se connecter' : loginMode === 'forgot' ? 'Recevoir un code' : 'Réinitialiser le mot de passe'} {!busy && <ArrowRight size={15} />}
            </button>
            {message && (
              <p role={messageType === 'error' ? 'alert' : 'status'} aria-live="polite"
                className={`mt-4 rounded-lg px-3 py-2.5 text-center text-xs font-semibold ${messageType === 'error' ? 'border border-[#f1c4bf] bg-[#fff7f6] text-[#b42318]' : 'border border-[#c9e8d1] bg-[#f4fcf7] text-[#16803c]'}`}>{message}</p>
            )}
          </form>
          <div className="mt-6 flex flex-col items-center gap-2">
            {loginMode === 'login' && (
              <button type="button"
                className="cursor-pointer text-[11px] font-bold text-[#0a2f5c] underline-offset-2 hover:underline focus-ring"
                onClick={() => { setLoginMode('forgot'); setMessage(''); }}>
                Mot de passe oublié ?
              </button>
            )}
            {loginMode === 'reset' && (
              <button type="button"
                className="cursor-pointer text-[11px] font-bold text-[#0a2f5c] underline-offset-2 hover:underline focus-ring"
                onClick={() => { setLoginMode('forgot'); setMessage(''); }}>
                Demander un autre code
              </button>
            )}
            {loginMode !== 'login' && (
              <button type="button"
                className="cursor-pointer text-[11px] font-bold text-[#0a2f5c] underline-offset-2 hover:underline focus-ring"
                onClick={() => { setLoginMode('login'); setMessage(''); }}>
                Revenir à la connexion
              </button>
            )}
          </div>
          <p className="mt-7 border-t border-[#eef2f6] pt-5 text-center text-[10px] leading-[1.7] text-[#8b98a7]">BVRM Investissement — console d’administration.<br />Toute tentative d’accès est enregistrée.</p>
        </section>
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

      <header className="sticky top-9 z-[60] flex h-16 items-center gap-2.5 border-b border-[#e6ebf1] bg-white/92 px-4 backdrop-blur-md lg:top-[43px] lg:px-7">
        <button
          className="flex cursor-pointer items-center justify-center rounded-lg border border-[#e2e8f0] bg-white p-2.5 text-[#0a2f5c] transition-colors duration-150 hover:bg-[#f6f9fc] focus-ring"
          aria-label={sidebarOpen ? 'Masquer la barre latérale' : 'Afficher la barre latérale'}
          aria-expanded={sidebarOpen}
          onClick={() => setSidebarOpen(v => !v)}
        >
          <Menu size={19} />
        </button>
        <span className="hidden h-6 w-px bg-[#e6ebf1] lg:block" />
        <div className="flex min-w-0 items-center gap-2.5">
          <img src="/logo-bvrm.jpg" alt="Logo BVRM Investissement" className="size-9 shrink-0 rounded-full object-contain" />
          <div className="hidden min-w-0 leading-tight sm:block">
            <strong className="block truncate text-[13px] font-bold tracking-[0.4px] text-[#0a2f5c]">Back-office</strong>
            <small className="block text-[9px] font-semibold uppercase tracking-[1.4px] text-[#a4862a]">{navItems.find(i => i.id === section)?.label}</small>
          </div>
        </div>
        <div className="ml-auto flex items-center gap-1.5 sm:gap-3">
          <RefreshButton refreshing={refreshing} onClick={refresh} label="Actualiser les données de cette page" />
          <span className="hidden h-6 w-px bg-[#e6ebf1] sm:block" />
          <span className="hidden items-center gap-2 text-[11px] font-semibold text-[#5c6b7d] md:flex">
            <Clock size={14} className="text-[#a4862a]" />
            <span className={num}>{time || '--:--:--'}</span>
            <small className="text-[8px] font-bold tracking-[1.2px] text-[#a6b2c1]">ABIDJAN</small>
          </span>
          <span className="hidden h-6 w-px bg-[#e6ebf1] md:block" />
          <div className="relative">
            <button
              className="relative flex cursor-pointer items-center justify-center rounded-lg border border-[#e2e8f0] bg-white p-2.5 text-[#0a2f5c] transition-colors duration-150 hover:bg-[#f6f9fc] focus-ring"
              aria-label={`Notifications : ${pending.length} demande(s) en attente`}
              aria-expanded={openMenu === 'bell'}
              onClick={() => setOpenMenu(m => m === 'bell' ? 'none' : 'bell')}
            >
              <Bell size={17} />
              {pending.length > 0 && <span className="absolute -right-1 -top-1 flex size-[17px] items-center justify-center rounded-full bg-[#dc2626] text-[8px] font-bold text-white">{pending.length}</span>}
            </button>
            {openMenu === 'bell' && (
              <>
                <button className="fixed inset-0 z-[75] cursor-default" aria-label="Fermer les notifications" onClick={() => setOpenMenu('none')} />
                <div className="absolute right-0 top-[calc(100%+12px)] z-[80] w-[380px] max-w-[calc(100vw-24px)] animate-slide-down overflow-hidden rounded-xl border border-[#e6ebf1] bg-white shadow-[0_25px_70px_#0a2f5c2e]">
                  <div className="flex items-center justify-between border-b border-[#eef2f6] px-4 py-3">
                    <strong className="text-[11px] font-bold uppercase tracking-[1px] text-[#0a2f5c]">Notifications</strong>
                    {pending.length > 0 && <span className="text-[10px] font-semibold text-[#a4862a]">{pending.length} en attente</span>}
                  </div>
                  {pending.length ? (
                    <ul className="max-h-[320px] overflow-y-auto">
                      {pending.slice(0, 5).map(r => (
                        <li key={r.id}>
                          <button
                            className="flex w-full cursor-pointer items-start gap-3 border-b border-[#f1f4f8] px-4 py-3.5 text-left transition-colors hover:bg-[#f6f9fc] focus-ring"
                            onClick={() => openRequest(r.id)}
                          >
                            <span className={`mt-0.5 size-2 shrink-0 rounded-full ${r.kind === 'withdrawal' ? 'bg-[#dc2626]' : 'bg-[#c9a227]'}`} />
                            <span className="min-w-0">
                              <strong className="block text-[11px] font-bold text-[#26374d]">{kindLabel(r)} · {r.amount ? `${fmt(Number(r.amount))} FCFA` : '—'}</strong>
                              <span className="mt-0.5 block text-[10px] leading-[1.6] text-[#77818f]">{r.first_name} {r.last_name}{r.serial_code ? ` · ${r.serial_code}` : ''}</span>
                            </span>
                            <ChevronRight size={14} className="ml-auto mt-1 shrink-0 text-[#a6b2c1]" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="px-4 py-7 text-center text-[11px] text-[#8b98a7]">Aucune notification. Tout est en ordre.</p>
                  )}
                </div>
              </>
            )}
          </div>
          <div className="relative">
            <button
              className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#e2e8f0] bg-white py-1.5 pl-1.5 pr-2.5 transition-colors duration-150 hover:bg-[#f6f9fc] focus-ring"
              aria-label="Menu du compte"
              aria-expanded={openMenu === 'user'}
              onClick={() => setOpenMenu(m => m === 'user' ? 'none' : 'user')}
            >
              <span className="flex size-8 items-center justify-center rounded-full bg-[#0a2f5c] text-[10px] font-bold text-[#e0c46c]">{(me?.full_name || email).charAt(0).toUpperCase()}</span>
              <span className="hidden min-w-0 text-left leading-tight sm:block">
                <strong className="block max-w-[130px] truncate text-[11px] font-bold text-[#26374d]">{me?.full_name || email}</strong>
                <small className="block max-w-[130px] truncate text-[9px] text-[#8794a5]">{email}</small>
              </span>
            </button>
            {openMenu === 'user' && (
              <>
                <button className="fixed inset-0 z-[75] cursor-default" aria-label="Fermer le menu du compte" onClick={() => setOpenMenu('none')} />
                <div className="absolute right-0 top-[calc(100%+12px)] z-[80] w-[290px] max-w-[calc(100vw-24px)] animate-slide-down overflow-hidden rounded-xl border border-[#e6ebf1] bg-white shadow-[0_25px_70px_#0a2f5c2e]">
                  <div className="border-b border-[#eef2f6] px-4 py-4">
                    <strong className="block truncate text-[12px] font-bold text-[#0a2f5c]">{me?.full_name || email}</strong>
                    <span className="mt-0.5 block truncate text-[10px] text-[#8794a5]">{email}</span>
                    <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#fdf6e3] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.7px] text-[#8a6d1a]"><ShieldCheck size={11} /> Administrateur</span>
                  </div>
                  <div className="p-1.5">
                    <button className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[11px] font-semibold text-[#26374d] transition-colors hover:bg-[#f1f5f9] focus-ring" onClick={() => { setOpenMenu('none'); goTo('profile'); }}>
                      <UserRound size={15} /> Mon profil
                    </button>
                    <button className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[11px] font-semibold text-[#b42323] transition-colors hover:bg-[#fdecec] focus-ring disabled:cursor-not-allowed disabled:opacity-40" disabled={busy} onClick={() => { setOpenMenu('none'); setConfirmLogout(true); }}>
                      <LogOut size={15} /> Se déconnecter
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <aside
        className={`fixed bottom-0 left-0 top-[100px] z-40 flex flex-col w-[272px] overflow-y-auto bg-[linear-gradient(168deg,#061c38_0%,#0a2f5c_55%,#0d3a68_100%)] text-[#f0f4f8] shadow-[18px_0_45px_#0a2f5c1a] transition-transform duration-300 ease-out lg:top-[107px] ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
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
          <p className="truncate text-xs font-semibold">{me?.full_name || email}</p>
          <p className="mt-0.5 break-all text-[10px] text-[#8fa6bf]">{email}</p>
          <span className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#c9a227]/15 px-2.5 py-1 text-[10px] font-bold text-[#dbb942] ring-1 ring-[#c9a227]/40">Administrateur</span>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3 py-4" aria-label="Sections du back-office">
          <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[1.6px] text-[#6d87a6]">Dashboard</p>
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = id === section;
            const badge = id === 'transactions' ? pending.length : id === 'kyc' ? kycPending.length : id === 'orders' ? pendingOrders.length : 0;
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
          <button disabled={busy} onClick={() => setConfirmLogout(true)}
            className="flex w-full items-center gap-3 rounded-xl border border-white/15 px-3.5 py-2.5 text-[11px] font-bold text-[#c8d6e5] transition-colors duration-200 hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-50">
            <LogOut size={15} /> Se déconnecter
          </button>
        </div>
      </aside>

      {sidebarOpen && (
        <button className="fixed inset-0 top-[100px] z-30 cursor-default bg-[#0a2f5c]/45 backdrop-blur-[2px] lg:hidden lg:top-[107px]" aria-label="Fermer la barre latérale" onClick={() => setSidebarOpen(false)} />
      )}

      <div className={`flex min-h-[calc(100vh-43px)] flex-col bg-[#f6f8fb] transition-[padding] duration-300 ease-out ${sidebarOpen ? sidebarWidth : 'lg:pl-0'}`}>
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

          {section === 'orders' && (
            <section className={panelClass}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef2f7] px-6 py-5">
                <div>
                  <small className="mb-1 block text-[9px] font-bold uppercase tracking-[1.6px] text-[#a4862a]">Salle de marché</small>
                  <h2 className="text-[22px] font-bold text-[#0a2f5c]">Passation des ordres</h2>
                  <p className="mt-0.5 text-xs text-slate-400">Achats et ventes d’actions et d’obligations transmis par les investisseurs : exécutez ou annulez les ordres en attente.</p>
                </div>
                <span className={`rounded-full px-3 py-1.5 text-[11px] font-bold ${pendingOrders.length ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/70' : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70'}`}>
                  {pendingOrders.length} ordre{pendingOrders.length > 1 ? 's' : ''} à traiter
                </span>
              </div>
              <div className="flex flex-col gap-2.5 px-6 py-5 lg:flex-row lg:items-center lg:gap-2">
                <label className="relative block min-w-0 flex-1">
                  <span className="sr-only">Rechercher par titre ou investisseur</span>
                  <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={orderFilters.query}
                    onChange={e => setOrderFilter('query', e.target.value)}
                    placeholder="Code ou nom du titre, nom de l’investisseur…"
                    className={`${controlClass} pl-9 placeholder:font-normal placeholder:text-slate-400`} />
                </label>
                <label className="block lg:w-[128px] lg:shrink-0">
                  <span className="sr-only">Sens de l’ordre</span>
                  <select value={orderFilters.side} onChange={e => setOrderFilter('side', e.target.value)} className={controlClass}>
                    <option value="all">Sens : tous</option>
                    <option value="buy">Achats</option>
                    <option value="sell">Ventes</option>
                  </select>
                </label>
                <label className="block lg:w-[168px] lg:shrink-0">
                  <span className="sr-only">Nature du titre</span>
                  <select value={orderFilters.kind} onChange={e => setOrderFilter('kind', e.target.value)} className={controlClass}>
                    <option value="all">Nature : toutes</option>
                    <option value="equity">Actions</option>
                    <option value="bond">Obligations</option>
                  </select>
                </label>
                <label className="block lg:w-[168px] lg:shrink-0">
                  <span className="sr-only">Statut de l’ordre</span>
                  <select value={orderFilters.status} onChange={e => setOrderFilter('status', e.target.value)} className={controlClass}>
                    <option value="all">Statut : tous</option>
                    {Object.entries(orderStatusLabel).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </label>
                {orderFiltersActive && (
                  <button
                    className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-[#e5eaf0] text-slate-500 transition hover:bg-slate-50"
                    title="Réinitialiser les filtres" aria-label="Réinitialiser les filtres"
                    onClick={() => setOrderFilters(emptyOrderFilters)}>
                    <RotateCcw size={15} />
                  </button>
                )}
              </div>
              <div className="overflow-x-auto border-t border-[#eef2f7]">
                <table className="w-full min-w-[1180px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="bg-[#0a2f5c] text-[10px] uppercase tracking-[1.1px] text-white">
                      <th scope="col" className="px-4 py-3.5 font-bold">Titre</th>
                      <th scope="col" className="px-4 py-3.5 font-bold">Nature</th>
                      <th scope="col" className="px-4 py-3.5 font-bold">Investisseur</th>
                      <th scope="col" className="px-4 py-3.5 font-bold">Sens</th>
                      <th scope="col" className="px-4 py-3.5 font-bold">Type</th>
                      <th scope="col" className="px-4 py-3.5 text-right font-bold">Quantité</th>
                      <th scope="col" className="px-4 py-3.5 text-right font-bold">Prix unit.</th>
                      <th scope="col" className="px-4 py-3.5 text-right font-bold">Montant brut</th>
                      <th scope="col" className="px-4 py-3.5 text-right font-bold">Frais</th>
                      <th scope="col" className="px-4 py-3.5 font-bold">Statut</th>
                      <th scope="col" className="px-4 py-3.5 font-bold">Transmis le</th>
                      <th scope="col" className="px-4 py-3.5 text-right font-bold">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ordersVisible.map(o => (
                      <tr key={o.id} className="border-t border-[#f1f5f9] transition-colors odd:bg-[#f8fafc]/50 hover:bg-[#f1f5f9]/40">
                        <td className="px-4 py-4">
                          <span className="block text-xs font-bold text-[#0a2f5c]">{o.code}</span>
                          <span className="block max-w-[220px] truncate text-[11px] text-slate-400">{o.name}</span>
                        </td>
                        <td className="px-4 py-4">
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${o.kind === 'bond' ? 'bg-[#fdf6e3] text-[#8a6d1a]' : 'bg-[#0a2f5c]/5 text-[#0a2f5c]'}`}>
                            {o.kind === 'bond' ? <Landmark size={11} /> : <TrendingUp size={11} />}{kindOfTitle(o.kind)}
                          </span>
                          {o.kind === 'bond' && o.coupon_rate && (
                            <span className="mt-1 block text-[10px] text-slate-400 tabular-nums">Coupon {Number(o.coupon_rate).toLocaleString('fr-FR')} % · {maturityLabel(o.maturity_date)}</span>
                          )}
                        </td>
                        <td className="px-4 py-4">
                          <button
                            className="flex cursor-pointer items-center gap-2.5 rounded-lg text-left transition-colors hover:opacity-80 focus-ring"
                            onClick={() => openInvestor(o.user_id)}
                            title="Ouvrir la fiche de l’investisseur">
                            <span className={avatarClass}>{initials(o.first_name, o.last_name)}</span>
                            <span>
                              <span className="block text-xs font-bold text-[#0a2f5c]">{o.first_name} {o.last_name}</span>
                            </span>
                          </button>
                        </td>
                        <td className="px-4 py-4">
                          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                            {o.side === 'buy' ? <ArrowDownLeft size={14} className="text-[#157347]" /> : <ArrowUpRight size={14} className="text-[#b42323]" />}
                            {o.side === 'buy' ? 'Achat' : 'Vente'}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-xs text-slate-600">{o.order_type === 'limit' ? 'Cours limité' : 'Au marché'}</td>
                        <td className="px-4 py-4 text-right text-xs font-bold text-[#0a2f5c] tabular-nums">{o.quantity}</td>
                        <td className="px-4 py-4 text-right text-xs font-semibold text-slate-600 tabular-nums">{fmt(Number(o.unit_price))} FCFA</td>
                        <td className="px-4 py-4 text-right text-xs font-bold text-[#0a2f5c] tabular-nums">{fmt(Number(o.gross))} FCFA</td>
                        <td className="px-4 py-4 text-right text-xs text-slate-500 tabular-nums">{fmt(Number(o.fee))} FCFA</td>
                        <td className="px-4 py-4">
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${orderPill[o.status] ?? 'bg-slate-100 text-slate-500'}`}>
                            <span className="h-1.5 w-1.5 rounded-full bg-current" />{orderStatusLabel[o.status] ?? o.status}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-[11px] text-slate-500">{date(o.created_at)}</td>
                        <td className="px-4 py-4">
                          {o.status === 'pending' ? (
                            <div className="flex justify-end gap-2">
                              <button disabled={busy} onClick={() => post({ action: 'execute-order', id: o.id }, `Ordre ${o.side === 'buy' ? 'd’achat' : 'de vente'} ${o.code} exécuté : titres et espèces mis à jour.`)}
                                className={`${actionBase} bg-emerald-600 text-white hover:bg-emerald-700`}>
                                <BadgeCheck size={14} /> Exécuter
                              </button>
                              <button disabled={busy} onClick={() => post({ action: 'cancel-order', id: o.id }, 'Ordre annulé : réservation libérée.')}
                                className={`${actionBase} border border-rose-200 text-rose-600 hover:bg-rose-50`}>
                                <Ban size={14} /> Annuler
                              </button>
                            </div>
                          ) : <p className="text-right text-slate-300">—</p>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!ordersVisible.length && (
                  <div className="flex flex-col items-center gap-2 py-14 text-center">
                    <Inbox size={28} className="text-slate-300" />
                    <p className="text-sm text-slate-500">
                      {orders.length ? 'Aucun résultat pour ces critères.' : 'Aucun ordre transmis pour le moment.'}
                    </p>
                    {orderFiltersActive && (
                      <button className="text-xs font-bold text-[#0a2f5c] underline underline-offset-4" onClick={() => setOrderFilters(emptyOrderFilters)}>
                        Réinitialiser les filtres
                      </button>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}

          {section === 'market' && (
            <section className={panelClass}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef2f7] px-6 py-5">
                <div>
                  <small className="mb-1 block text-[9px] font-bold uppercase tracking-[1.6px] text-[#a4862a]">Salle de marché</small>
                  <h2 className="text-[22px] font-bold text-[#0a2f5c]">Gestion des cotations</h2>
                  <p className="mt-0.5 text-xs text-slate-400">Modifiez les cotations des actions et obligations et les cours de clôture officiels des indices. Chaque modification est enregistrée dans la base de données et devient visible sur le site public. Les achats et ventes restent du ressort des investisseurs.</p>
                </div>
              </div>
              <div className="p-6">
                <MarketCard
                  tab={marketTab}
                  onTab={setMarketTab}
                  data={marketData ?? undefined}
                  showIndices
                  editable
                  showTrade={false}
                  onSaveQuote={saveQuote}
                />
              </div>
            </section>
          )}
          {section === 'investors' && (
            investor || investorLoading ? (() => {
              const p = investor?.profile;
              const cashAvailable = p ? Number(p.available ?? 0) : 0;
              const cashReserved = p ? Number(p.reserved ?? 0) : 0;
              const portfolioValue = p ? Number(p.portfolio_value ?? 0) : 0;
              return <>
                <button
                  className="mb-4 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#e5eaf0] bg-white px-3.5 py-2.5 text-xs font-bold text-[#0a2f5c] transition-colors hover:bg-[#f6f9fc] focus-ring"
                  onClick={closeInvestor}>
                  <ArrowLeft size={15} /> Retour à la liste des investisseurs
                </button>
                {investorLoading && (
                  <section className={`${panelClass} flex flex-col items-center justify-center gap-4 p-12`} role="status">
                    <img src="/logo-bvrm.jpg" alt="" className="size-12 animate-pulse rounded-full object-contain" />
                    <p className="text-xs text-[#77818f]">Chargement de la fiche investisseur…</p>
                  </section>
                )}
                {!investorLoading && p && (
                  <>
                    <section className={`${panelClass} p-6`}>
                      <div className="flex flex-wrap items-center gap-4">
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(160deg,#0a2f5c,#0d3a68)] text-[13px] font-bold text-[#dbb942]">{initials(p.first_name, p.last_name)}</span>
                        <div className="min-w-0">
                          <h2 className="truncate text-[22px] font-bold text-[#0a2f5c]">{p.first_name} {p.last_name}</h2>
                          <span className="block text-xs text-slate-500">{p.contact_email ?? 'E-mail non renseigné'}</span>
                        </div>
                        <div className="ml-auto flex flex-wrap gap-2">
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${kycPill[p.kyc_status ?? 'draft'] ?? 'bg-slate-100 text-slate-500 ring-1 ring-slate-200'}`}>
                            <ShieldCheck size={11} /> KYC : {kycStatusLabel[p.kyc_status ?? 'draft'] ?? (p.kyc_status === 'draft' ? 'Brouillon' : (p.kyc_status ?? 'Non soumis'))}
                          </span>
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${p.activated_at ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70' : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/70'}`}>
                            <BadgeCheck size={11} /> {p.activated_at ? 'Compte activé' : 'Compte non activé'}
                          </span>
                        </div>
                      </div>
                      <dl className="mt-6 grid gap-4 border-t border-[#eef2f7] pt-5 sm:grid-cols-2 lg:grid-cols-4">
                        {[
                          { k: 'Téléphone', v: p.phone },
                          { k: 'Pays', v: countryName(p.country_code) },
                          { k: 'Inscrit le', v: date(p.created_at) },
                          { k: 'Compte espèces', v: p.opened_at ? `Ouvert le ${date(p.opened_at)}` : 'Non ouvert' },
                          { k: 'Espèces disponibles', v: `${fmt(cashAvailable)} FCFA` },
                          { k: 'Espèces réservées', v: `${fmt(cashReserved)} FCFA` },
                          { k: 'Valeur des titres', v: `${fmt(portfolioValue)} FCFA` },
                          { k: 'Actif total', v: `${fmt(cashAvailable + cashReserved + portfolioValue)} FCFA` },
                        ].map(item => (
                          <div key={item.k}>
                            <dt className="text-[9px] font-bold uppercase tracking-[1.1px] text-[#8794a5]">{item.k}</dt>
                            <dd className={`mt-1 text-xs font-bold text-[#0a2f5c] tabular-nums`}>{item.v}</dd>
                          </div>
                        ))}
                      </dl>
                    </section>
                    <section className={`${panelClass} mt-4`}>
                      <div className="border-b border-[#eef2f7] px-6 py-5">
                        <small className="mb-1 block text-[9px] font-bold uppercase tracking-[1.6px] text-[#a4862a]">Caisse</small>
                        <h3 className="text-[16px] font-bold text-[#0a2f5c]">Dépôts et retraits</h3>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                          <thead>
                            <tr className="bg-[#0a2f5c] text-[10px] uppercase tracking-[1.1px] text-white">
                              <th scope="col" className="px-4 py-3 font-bold">N° de série</th>
                              <th scope="col" className="px-4 py-3 font-bold">Type</th>
                              <th scope="col" className="px-4 py-3 font-bold">Canal</th>
                              <th scope="col" className="px-4 py-3 text-right font-bold">Montant</th>
                              <th scope="col" className="px-4 py-3 font-bold">Statut</th>
                              <th scope="col" className="px-4 py-3 font-bold">Demande</th>
                              <th scope="col" className="px-4 py-3 font-bold">Crédité le</th>
                            </tr>
                          </thead>
                          <tbody>
                            {investor!.operations.map(r => (
                              <tr key={r.id} className="border-t border-[#f1f5f9] transition-colors odd:bg-[#f8fafc]/50 hover:bg-[#f1f5f9]/40">
                                <td className="px-4 py-3.5"><code className="rounded-md border border-[#e5eaf0] bg-white px-2 py-1 text-[11px] font-bold tracking-wider text-[#0a2f5c]">{r.serial_code ?? '—'}</code></td>
                                <td className="px-4 py-3.5 text-xs font-semibold text-slate-600">{kindLabel(r)}</td>
                                <td className="px-4 py-3.5 text-xs text-slate-600">{channelLabel(r.channel)}{r.provider_name ? <span className="block text-[10px] text-slate-400">{r.provider_name}</span> : null}</td>
                                <td className="px-4 py-3.5 text-right text-xs font-bold text-[#0a2f5c] tabular-nums">{r.amount ? `${fmt(Number(r.amount))} FCFA` : '—'}</td>
                                <td className="px-4 py-3.5">
                                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${statusPill[r.status] ?? 'bg-slate-100 text-slate-500'}`}>
                                    <span className="h-1.5 w-1.5 rounded-full bg-current" />{statusLabel[r.status] ?? r.status}
                                  </span>
                                </td>
                                <td className="px-4 py-3.5 text-[11px] text-slate-500">{date(r.created_at)}</td>
                                <td className="px-4 py-3.5 text-[11px] text-slate-500">{r.credited_at ? date(r.credited_at) : '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {!investor!.operations.length && (
                          <p className="py-10 text-center text-sm text-slate-500">Aucun dépôt ni retrait pour cet investisseur.</p>
                        )}
                      </div>
                    </section>
                    <section className={`${panelClass} mt-4`}>
                      <div className="border-b border-[#eef2f7] px-6 py-5">
                        <small className="mb-1 block text-[9px] font-bold uppercase tracking-[1.6px] text-[#a4862a]">Portefeuille</small>
                        <h3 className="text-[16px] font-bold text-[#0a2f5c]">Actions et obligations détenues</h3>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[860px] border-collapse text-left text-sm">
                          <thead>
                            <tr className="bg-[#0a2f5c] text-[10px] uppercase tracking-[1.1px] text-white">
                              <th scope="col" className="px-4 py-3 font-bold">Titre</th>
                              <th scope="col" className="px-4 py-3 font-bold">Nature</th>
                              <th scope="col" className="px-4 py-3 text-right font-bold">Disponible</th>
                              <th scope="col" className="px-4 py-3 text-right font-bold">Réservé</th>
                              <th scope="col" className="px-4 py-3 text-right font-bold">Dernier cours</th>
                              <th scope="col" className="px-4 py-3 text-right font-bold">Valorisation</th>
                            </tr>
                          </thead>
                          <tbody>
                            {investor!.holdings.map(h => (
                              <tr key={h.instrument_id} className="border-t border-[#f1f5f9] transition-colors odd:bg-[#f8fafc]/50 hover:bg-[#f1f5f9]/40">
                                <td className="px-4 py-3.5">
                                  <span className="block text-xs font-bold text-[#0a2f5c]">{h.code}</span>
                                  <span className="block max-w-[240px] truncate text-[11px] text-slate-400">{h.name}</span>
                                </td>
                                <td className="px-4 py-3.5">
                                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${h.kind === 'bond' ? 'bg-[#fdf6e3] text-[#8a6d1a]' : 'bg-[#0a2f5c]/5 text-[#0a2f5c]'}`}>
                                    {h.kind === 'bond' ? <Landmark size={11} /> : <TrendingUp size={11} />}{kindOfTitle(h.kind)}
                                  </span>
                                  {h.kind === 'bond' && h.coupon_rate && (
                                    <span className="mt-1 block text-[10px] text-slate-400 tabular-nums">Coupon {Number(h.coupon_rate).toLocaleString('fr-FR')} % · échéance {maturityLabel(h.maturity_date)}</span>
                                  )}
                                </td>
                                <td className="px-4 py-3.5 text-right text-xs font-bold text-[#0a2f5c] tabular-nums">{h.available}</td>
                                <td className="px-4 py-3.5 text-right text-xs text-slate-500 tabular-nums">{h.reserved}</td>
                                <td className="px-4 py-3.5 text-right text-xs font-semibold text-slate-600 tabular-nums">{h.last_price ? `${fmt(Number(h.last_price))} FCFA` : '—'}</td>
                                <td className="px-4 py-3.5 text-right text-xs font-bold text-[#0a2f5c] tabular-nums">{h.valuation ? `${fmt(Number(h.valuation))} FCFA` : '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {!investor!.holdings.length && (
                          <p className="py-10 text-center text-sm text-slate-500">Aucun titre détenu : les lignes apparaîtront après exécution des ordres d’achat.</p>
                        )}
                      </div>
                    </section>
                    <section className={`${panelClass} mt-4`}>
                      <div className="border-b border-[#eef2f7] px-6 py-5">
                        <small className="mb-1 block text-[9px] font-bold uppercase tracking-[1.6px] text-[#a4862a]">Négociation</small>
                        <h3 className="text-[16px] font-bold text-[#0a2f5c]">Actions et obligations achetées et vendues</h3>
                        <p className="mt-0.5 text-xs text-slate-400">Historique complet des ordres transmis par cet investisseur.</p>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[900px] border-collapse text-left text-sm">
                          <thead>
                            <tr className="bg-[#0a2f5c] text-[10px] uppercase tracking-[1.1px] text-white">
                              <th scope="col" className="px-4 py-3 font-bold">Date</th>
                              <th scope="col" className="px-4 py-3 font-bold">Titre</th>
                              <th scope="col" className="px-4 py-3 font-bold">Nature</th>
                              <th scope="col" className="px-4 py-3 font-bold">Sens</th>
                              <th scope="col" className="px-4 py-3 font-bold">Type</th>
                              <th scope="col" className="px-4 py-3 text-right font-bold">Quantité</th>
                              <th scope="col" className="px-4 py-3 text-right font-bold">Prix unit.</th>
                              <th scope="col" className="px-4 py-3 text-right font-bold">Montant brut</th>
                              <th scope="col" className="px-4 py-3 font-bold">Statut</th>
                            </tr>
                          </thead>
                          <tbody>
                            {investor!.orders.map(o => (
                              <tr key={o.id} className="border-t border-[#f1f5f9] transition-colors odd:bg-[#f8fafc]/50 hover:bg-[#f1f5f9]/40">
                                <td className="px-4 py-3.5 text-[11px] text-slate-500">{date(o.created_at)}</td>
                                <td className="px-4 py-3.5">
                                  <span className="block text-xs font-bold text-[#0a2f5c]">{o.code}</span>
                                  <span className="block max-w-[200px] truncate text-[11px] text-slate-400">{o.name}</span>
                                </td>
                                <td className="px-4 py-3.5 text-xs font-semibold text-slate-600">{kindOfTitle(o.kind)}</td>
                                <td className="px-4 py-3.5">
                                  <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                                    {o.side === 'buy' ? <ArrowDownLeft size={14} className="text-[#157347]" /> : <ArrowUpRight size={14} className="text-[#b42323]" />}
                                    {o.side === 'buy' ? 'Achat' : 'Vente'}
                                  </span>
                                </td>
                                <td className="px-4 py-3.5 text-xs text-slate-600">{o.order_type === 'limit' ? 'Cours limité' : 'Au marché'}</td>
                                <td className="px-4 py-3.5 text-right text-xs font-bold text-[#0a2f5c] tabular-nums">{o.quantity}</td>
                                <td className="px-4 py-3.5 text-right text-xs font-semibold text-slate-600 tabular-nums">{fmt(Number(o.unit_price))} FCFA</td>
                                <td className="px-4 py-3.5 text-right text-xs font-bold text-[#0a2f5c] tabular-nums">{fmt(Number(o.gross))} FCFA</td>
                                <td className="px-4 py-3.5">
                                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${orderPill[o.status] ?? 'bg-slate-100 text-slate-500'}`}>
                                    <span className="h-1.5 w-1.5 rounded-full bg-current" />{orderStatusLabel[o.status] ?? o.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {!investor!.orders.length && (
                          <p className="py-10 text-center text-sm text-slate-500">Aucun ordre transmis par cet investisseur.</p>
                        )}
                      </div>
                    </section>
                  </>
                )}
              </>;
            })() : (() => {
              const totalCash = investors.reduce((sum, i) => sum + Number(i.cash_available ?? 0) + Number(i.cash_reserved ?? 0), 0);
              const totalPortfolio = investors.reduce((sum, i) => sum + Number(i.portfolio_value ?? 0), 0);
              const activatedCount = investors.filter(i => i.activated_at).length;
              return <>
                <section className={`${panelClass} p-6`}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <small className="mb-1 block text-[9px] font-bold uppercase tracking-[1.6px] text-[#a4862a]">Clients</small>
                      <h2 className="text-[22px] font-bold text-[#0a2f5c]">Investisseurs</h2>
                      <p className="mt-0.5 text-xs text-slate-400">Cliquez sur un investisseur pour ouvrir sa fiche complète : profil, dépôts/retraits, titres détenus et ordres.</p>
                    </div>
                    <span className="rounded-full bg-[#0a2f5c]/5 px-3 py-1.5 text-[11px] font-bold text-[#0a2f5c]">
                      {investorsVisible.length} investisseur{investorsVisible.length > 1 ? 's' : ''}
                    </span>
                  </div>
                  <dl className="mt-5 grid gap-4 border-t border-[#eef2f7] pt-5 sm:grid-cols-3">
                    {[
                      { k: 'Comptes activés', v: `${activatedCount} / ${investors.length}` },
                      { k: 'Encours espèces', v: `${fmt(totalCash)} FCFA` },
                      { k: 'Encours titres', v: `${fmt(totalPortfolio)} FCFA` },
                    ].map(item => (
                      <div key={item.k}>
                        <dt className="text-[9px] font-bold uppercase tracking-[1.1px] text-[#8794a5]">{item.k}</dt>
                        <dd className="mt-1 text-sm font-bold text-[#0a2f5c] tabular-nums">{item.v}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
                <section className={`${panelClass} mt-4`}>
                  <div className="px-6 py-5">
                    <label className="relative block">
                      <span className="sr-only">Rechercher un investisseur par nom, e-mail ou téléphone</span>
                      <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        type="search"
                        value={investorQuery}
                        onChange={e => setInvestorQuery(e.target.value)}
                        placeholder="Nom, e-mail ou téléphone de l’investisseur…"
                        className={`${controlClass} pl-9 placeholder:font-normal placeholder:text-slate-400`} />
                    </label>
                  </div>
                  <div className="overflow-x-auto border-t border-[#eef2f7]">
                    <table className="w-full min-w-[980px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="bg-[#0a2f5c] text-[10px] uppercase tracking-[1.1px] text-white">
                          <th scope="col" className="px-4 py-3.5 font-bold">Investisseur</th>
                          <th scope="col" className="px-4 py-3.5 font-bold">Téléphone</th>
                          <th scope="col" className="px-4 py-3.5 font-bold">Pays</th>
                          <th scope="col" className="px-4 py-3.5 font-bold">KYC</th>
                          <th scope="col" className="px-4 py-3.5 font-bold">Compte</th>
                          <th scope="col" className="px-4 py-3.5 text-right font-bold">Espèces</th>
                          <th scope="col" className="px-4 py-3.5 text-right font-bold">Titres</th>
                          <th scope="col" className="px-4 py-3.5 text-right font-bold">Ordres</th>
                          <th scope="col" className="px-4 py-3.5 text-right font-bold"><span className="sr-only">Ouvrir la fiche</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {investorsVisible.map(i => (
                          <tr key={i.user_id}
                            className="cursor-pointer border-t border-[#f1f5f9] transition-colors odd:bg-[#f8fafc]/50 hover:bg-[#f1f5f9]/40"
                            onClick={() => openInvestor(i.user_id)}>
                            <td className="px-4 py-4">
                              <span className="flex items-center gap-2.5">
                                <span className={avatarClass}>{initials(i.first_name, i.last_name)}</span>
                                <span>
                                  <span className="block text-xs font-bold text-[#0a2f5c]">{i.first_name} {i.last_name}</span>
                                  <span className="block text-[11px] text-slate-400">{i.contact_email ?? 'E-mail non renseigné'}</span>
                                </span>
                              </span>
                            </td>
                            <td className="px-4 py-4 text-xs font-semibold text-slate-600 tabular-nums">{i.phone}</td>
                            <td className="px-4 py-4 text-xs text-slate-600">{countryName(i.country_code)}</td>
                            <td className="px-4 py-4">
                              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${kycPill[i.kyc_status ?? 'draft'] ?? 'bg-slate-100 text-slate-500 ring-1 ring-slate-200'}`}>
                                <span className="h-1.5 w-1.5 rounded-full bg-current" />{kycStatusLabel[i.kyc_status ?? 'draft'] ?? (i.kyc_status === 'draft' ? 'Brouillon' : (i.kyc_status ?? 'Non soumis'))}
                              </span>
                            </td>
                            <td className="px-4 py-4">
                              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ${i.activated_at ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70' : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/70'}`}>
                                <span className="h-1.5 w-1.5 rounded-full bg-current" />{i.activated_at ? 'Activé' : 'Non activé'}
                              </span>
                            </td>
                            <td className="px-4 py-4 text-right text-xs font-bold text-[#0a2f5c] tabular-nums">{fmt(Number(i.cash_available ?? 0) + Number(i.cash_reserved ?? 0))} FCFA</td>
                            <td className="px-4 py-4 text-right text-xs font-bold text-[#0a2f5c] tabular-nums">{fmt(Number(i.portfolio_value ?? 0))} FCFA</td>
                            <td className="px-4 py-4 text-right text-xs font-semibold text-slate-600 tabular-nums">{i.order_count}</td>
                            <td className="px-4 py-4 text-right"><ChevronRight size={16} className="ml-auto text-[#a6b2c1]" /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!investorsVisible.length && (
                      <div className="flex flex-col items-center gap-2 py-14 text-center">
                        <Users size={28} className="text-slate-300" />
                        <p className="text-sm text-slate-500">
                          {investors.length ? 'Aucun investisseur ne correspond à cette recherche.' : 'Aucun investisseur enregistré pour le moment.'}
                        </p>
                      </div>
                    )}
                  </div>
                </section>
              </>;
            })()
          )}

          {section === 'profile' && (
            <div className="flex flex-col gap-4">
              <section className={panelClass}>
                <div className="border-b border-[#eef2f7] px-6 py-5">
                  <h2 className="text-[17px] font-bold text-[#0a2f5c]">Mon profil</h2>
                  <p className="mt-1 text-xs leading-[1.7] text-[#77818f]">
                    L’e-mail et le mot de passe sont gérés par Neon Auth ; le nom complet et le téléphone complètent votre profil back-office.
                  </p>
                </div>
                <form key={me?.email ?? 'me'} onSubmit={submitProfile} className="grid max-w-[620px] gap-4 px-6 py-5">
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase tracking-[1.1px] text-[#5c6b7d]">Nom complet</span>
                    <input name="full_name" required minLength={2} maxLength={80} defaultValue={me?.full_name ?? ''} className={`${controlClass} mt-1.5`} />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase tracking-[1.1px] text-[#5c6b7d]">Téléphone</span>
                    <input name="phone" type="tel" placeholder="+2250700000000" defaultValue={me?.phone ?? ''} className={`${controlClass} mt-1.5`} />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase tracking-[1.1px] text-[#5c6b7d]">E-mail (Neon Auth)</span>
                    <input value={me?.email ?? email} readOnly disabled className={`${controlClass} mt-1.5 opacity-60`} />
                  </label>
                  <button type="submit" disabled={busy}
                    className={`${actionBase} w-fit cursor-pointer bg-[#0a2f5c] text-white transition-colors hover:bg-[#12457f]`}>
                    Enregistrer
                  </button>
                </form>
              </section>
              <section className={panelClass}>
                <div className="border-b border-[#eef2f7] px-6 py-5">
                  <h2 className="text-[17px] font-bold text-[#0a2f5c]">Modifier mon mot de passe</h2>
                  <p className="mt-1 text-xs leading-[1.7] text-[#77818f]">
                    Le changement ferme vos autres sessions. En cas d’oubli, utilisez « Mot de passe oublié ? » depuis l’écran de connexion.
                  </p>
                </div>
                <form onSubmit={submitPassword} className="grid max-w-[620px] gap-4 px-6 py-5">
                  <label className="block">
                    <span className="text-[10px] font-bold uppercase tracking-[1.1px] text-[#5c6b7d]">Mot de passe actuel</span>
                    <input name="currentPassword" type="password" required autoComplete="current-password" className={`${controlClass} mt-1.5`} />
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-[10px] font-bold uppercase tracking-[1.1px] text-[#5c6b7d]">Nouveau mot de passe</span>
                      <input name="newPassword" type="password" required minLength={8} maxLength={128} autoComplete="new-password" className={`${controlClass} mt-1.5`} />
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-bold uppercase tracking-[1.1px] text-[#5c6b7d]">Confirmation</span>
                      <input name="confirm" type="password" required minLength={8} maxLength={128} autoComplete="new-password" className={`${controlClass} mt-1.5`} />
                    </label>
                  </div>
                  <p className="text-[11px] leading-[1.7] text-[#77818f]">Au moins 8 caractères, une majuscule, une minuscule, un chiffre et un caractère spécial.</p>
                  <button type="submit" disabled={busy}
                    className={`${actionBase} w-fit cursor-pointer bg-[#0a2f5c] text-white transition-colors hover:bg-[#12457f]`}>
                    <KeyRound size={14} /> Modifier le mot de passe
                  </button>
                </form>
              </section>
            </div>
          )}

          {section === 'admins' && (
            <>
              <section className={`${panelClass} mb-4 flex flex-wrap items-center justify-between gap-3 px-6 py-5`}>
                <div>
                  <h2 className="text-[17px] font-bold text-[#0a2f5c]">Administrateurs</h2>
                  <p className="mt-1 max-w-[640px] text-xs leading-[1.7] text-[#77818f]">
                    Comptes gérés par Neon Auth : chaque administrateur porte le rôle « admin » et dispose des mêmes privilèges que vous.
                  </p>
                </div>
                <button type="button" disabled={busy} onClick={() => { setAddAdminError(''); setAddAdminOpen(true); }}
                  className={`${actionBase} cursor-pointer bg-[#0a2f5c] text-white transition-colors hover:bg-[#12457f]`}>
                  <UserPlus size={14} /> Ajouter un administrateur
                </button>
              </section>
              <section className={panelClass}>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="bg-[#0a2f5c] text-[10px] uppercase tracking-[1.1px] text-white">
                        <th scope="col" className="px-4 py-3.5 font-bold">Administrateur</th>
                        <th scope="col" className="px-4 py-3.5 font-bold">Téléphone</th>
                        <th scope="col" className="px-4 py-3.5 font-bold">Ajouté le</th>
                      </tr>
                    </thead>
                    <tbody>
                      {admins.map(a => (
                        <tr key={a.email} className="border-t border-[#f1f5f9] transition-colors odd:bg-[#f8fafc]/50">
                          <td className="px-4 py-4">
                            <span className="flex items-center gap-2.5">
                              <span className={avatarClass}>{nameInitials(a.full_name)}</span>
                              <span>
                                <span className="flex items-center gap-2">
                                  <span className="block text-xs font-bold text-[#0a2f5c]">{a.full_name}</span>
                                  {a.email === me?.email && (
                                    <span className="rounded-full bg-[#fdf6e3] px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.7px] text-[#8a6d1a]">Vous</span>
                                  )}
                                </span>
                                <span className="block text-[11px] text-slate-400">{a.email}</span>
                              </span>
                            </span>
                          </td>
                          <td className="px-4 py-4 text-xs font-semibold text-slate-600 tabular-nums">{a.phone ?? '—'}</td>
                          <td className="px-4 py-4 text-xs text-slate-600">{date(a.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!admins.length && (
                    <div className="flex flex-col items-center gap-2 py-14 text-center">
                      <UserPlus size={28} className="text-slate-300" />
                      <p className="text-sm text-slate-500">Aucun administrateur enregistré pour le moment.</p>
                    </div>
                  )}
                </div>
              </section>
            </>
          )}
        </main>
        <footer className="py-6 text-center text-xs text-slate-400">BVRM Investissement — console d’administration</footer>
      </div>

      <Dialog.Root open={confirmLogout} onOpenChange={o => { if (!o) setConfirmLogout(false); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[90] animate-fade-in bg-[#052142b3] backdrop-blur-[6px]" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-[95] w-[520px] max-w-[94vw] -translate-x-1/2 -translate-y-1/2 animate-modal-in rounded-2xl bg-white p-7 shadow-[0_30px_120px_#041a3766] max-[760px]:p-5">
            <Dialog.Close className="absolute right-4 top-4 cursor-pointer rounded-md p-1.5 text-[#8e9bad] transition-colors hover:bg-[#f1f4f8] hover:text-[#0a2f5c] focus-ring" aria-label="Fermer"><X size={18} /></Dialog.Close>
            <span className="mb-2.5 block text-[9px] font-[750] uppercase tracking-[1.8px] text-[#a4862a]">Session</span>
            <Dialog.Title className="mb-3 pr-8 text-[21px] font-bold leading-[1.25] tracking-[-0.02em] text-[#0a2f5c]">Se déconnecter du back-office ?</Dialog.Title>
            <Dialog.Description className="text-xs leading-[1.75] text-[#77818f]">
              Vous devrez saisir vos identifiants pour accéder à nouveau à la console d’administration.
            </Dialog.Description>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-end">
              <button
                className="cursor-pointer rounded-lg border border-[#dde5ed] bg-white px-4 py-2.5 text-xs font-bold text-[#33455c] transition-colors hover:bg-[#f6f9fc] focus-ring disabled:cursor-not-allowed disabled:opacity-40"
                disabled={busy}
                onClick={() => setConfirmLogout(false)}>
                Annuler
              </button>
              <button
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#b42323] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#9c1d1d] focus-ring disabled:cursor-not-allowed disabled:opacity-40"
                disabled={busy}
                onClick={logout}>
                <LogOut size={14} /> {busy ? 'Déconnexion…' : 'Se déconnecter'}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root open={addAdminOpen} onOpenChange={o => { if (!o) setAddAdminOpen(false); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[90] animate-fade-in bg-[#052142b3] backdrop-blur-[6px]" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-[95] max-h-[92vh] w-[520px] max-w-[94vw] -translate-x-1/2 -translate-y-1/2 animate-modal-in overflow-y-auto rounded-2xl bg-white p-7 shadow-[0_30px_120px_#041a3766] max-[760px]:p-5">
            <Dialog.Close className="absolute right-4 top-4 cursor-pointer rounded-md p-1.5 text-[#8e9bad] transition-colors hover:bg-[#f1f4f8] hover:text-[#0a2f5c] focus-ring" aria-label="Fermer"><X size={18} /></Dialog.Close>
            <span className="mb-2.5 block text-[9px] font-[750] uppercase tracking-[1.8px] text-[#a4862a]">Neon Auth</span>
            <Dialog.Title className="mb-3 pr-8 text-[21px] font-bold leading-[1.25] tracking-[-0.02em] text-[#0a2f5c]">Ajouter un administrateur</Dialog.Title>
            <Dialog.Description className="text-xs leading-[1.75] text-[#77818f]">
              Le compte est créé dans Neon Auth avec le rôle « admin » : les mêmes privilèges que le vôtre, y compris l’ajout d’autres administrateurs.
            </Dialog.Description>
            <form onSubmit={submitCreateAdmin} className="mt-5 grid gap-4">
              <label className="block">
                <span className="text-[10px] font-bold uppercase tracking-[1.1px] text-[#5c6b7d]">Nom complet</span>
                <input name="full_name" required minLength={2} maxLength={80} className={`${controlClass} mt-1.5`} />
              </label>
              <label className="block">
                <span className="text-[10px] font-bold uppercase tracking-[1.1px] text-[#5c6b7d]">Adresse e-mail</span>
                <input name="email" type="email" required maxLength={254} placeholder="admin@exemple.com" className={`${controlClass} mt-1.5`} />
              </label>
              <label className="block">
                <span className="text-[10px] font-bold uppercase tracking-[1.1px] text-[#5c6b7d]">Téléphone</span>
                <input name="phone" type="tel" required placeholder="+2250700000000" className={`${controlClass} mt-1.5`} />
              </label>
              <label className="block">
                <span className="text-[10px] font-bold uppercase tracking-[1.1px] text-[#5c6b7d]">Mot de passe initial</span>
                <input name="password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" className={`${controlClass} mt-1.5`} />
              </label>
              <p className="text-[11px] leading-[1.7] text-[#77818f]">
                Au moins 8 caractères, une majuscule, une minuscule, un chiffre et un caractère spécial. Communiquez ces identifiants à l’intéressé de façon sécurisée.
              </p>
              {addAdminError && (
                <p role="alert" className="rounded-lg border border-[#f1c4bf] bg-[#fff7f6] px-3 py-2.5 text-xs font-semibold text-[#b42318]">{addAdminError}</p>
              )}
              <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-end">
                <button type="button" disabled={busy} onClick={() => setAddAdminOpen(false)}
                  className="cursor-pointer rounded-lg border border-[#dde5ed] bg-white px-4 py-2.5 text-xs font-bold text-[#33455c] transition-colors hover:bg-[#f6f9fc] focus-ring disabled:cursor-not-allowed disabled:opacity-40">
                  Annuler
                </button>
                <button type="submit" disabled={busy}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#0a2f5c] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#12457f] focus-ring disabled:cursor-not-allowed disabled:opacity-40">
                  <UserPlus size={14} /> {busy ? 'Création…' : 'Créer l’administrateur'}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
