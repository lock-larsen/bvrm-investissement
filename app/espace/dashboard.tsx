'use client';

import { useEffect, useMemo, useState, type ComponentType, type FormEvent, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  BadgeCheck,
  Bell,
  ChartNoAxesCombined,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Landmark,
  LayoutDashboard,
  LifeBuoy,
  LockKeyhole,
  LogOut,
  Menu,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  Plus,
  TrendingUp,
  UserRound,
  Wallet,
  X,
} from 'lucide-react';
import { stocks, bonds, fmt, variation } from '../data';
import { Button } from '../../components/ui/button';
import { CountNumber } from '../../components/count-number';
import { RefreshButton } from '../../components/refresh-button';
import { authRequest } from '../account-client';
import { countries, isStrongPassword } from '../../lib/onboarding';

type Row = Record<string, string>;
type Account = {
  email: string; name?: string; profile: Row | null; wallet: Row; positions: Row[]; orders: Row[];
  documents: Row[]; operations: Row[]; providers: Row[]; activated: boolean;
};
type SectionId = 'dashboard' | 'ordres' | 'operations' | 'documents' | 'releves' | 'assistance' | 'profil';
type Tone = 'green' | 'amber' | 'red' | 'blue' | 'gray';

const titles = [...stocks, ...bonds];
const kinds = { 'identity-card': 'CNI', passport: 'Passeport', 'residence-card': 'Carte de séjour', selfie: 'Selfie de contrôle', 'address-proof': 'Justificatif de domicile', 'bank-statement': 'Relevé bancaire', 'payment-proof': 'Justificatif de paiement' };
const status = { pending: 'En attente', processing: 'En traitement', completed: 'Crédité', executed: 'Exécuté', cancelled: 'Annulé', draft: 'Brouillon', submitted: 'Soumis', approved: 'Validé', rejected: 'Refusé', quarantined: 'En contrôle', accepted: 'Accepté' };
const statusTone: Record<string, Tone> = { completed: 'green', executed: 'green', credited: 'green', approved: 'green', accepted: 'green', pending: 'amber', processing: 'blue', submitted: 'blue', quarantined: 'blue', cancelled: 'gray', draft: 'gray', rejected: 'red' };
const kycBadgeStyles: Record<string, string> = { approved: 'bg-[#e7f6ee] text-[#157347]', submitted: 'bg-[#fdf6e3] text-[#8a6d1a]', rejected: 'bg-[#fdecec] text-[#b42323]' };
const opLabel = (o: Row) => o.kind === 'deposit' ? (o.is_activation ? 'Dépôt d’activation' : 'Dépôt') : o.kind === 'withdrawal' ? 'Retrait' : 'Attestation';
const opStatus = (o: Row) => o.kind === 'deposit' && o.status === 'pending' ? 'En attente de confirmation de l’agent' : status[o.status] ?? o.status;
const channelLabel = (channel: string) => channel === 'mobile_money' ? 'Mobile Money' : 'Virement bancaire';
const providerLabel = (providers: Row[], slug?: string | null) => slug ? providers.find(p => p.slug === slug)?.name ?? '' : '';
const providerInitials = (name: string) => name.split(/[\s'’\-()]+/).filter(Boolean).slice(0, 2).map(w => w[0]!).join('').toUpperCase();
const waLink = (serial: string, amount: number, channel: string, name: string, provider?: string) =>
  `https://wa.me/?text=${encodeURIComponent(`Bonjour, je souhaite créditer mon compte BVRM.\nNuméro de série : ${serial}\nMontant : ${fmt(amount)} FCFA\nMoyen de paiement : ${provider || channelLabel(channel)}\nTitulaire : ${name}`)}`;
const sections: { id: SectionId; label: string; icon: ComponentType<{ size?: number | string; className?: string }> }[] = [
  { id: 'dashboard', label: 'Vue d’ensemble', icon: LayoutDashboard },
  { id: 'ordres', label: 'Ordres et portefeuille', icon: TrendingUp },
  { id: 'operations', label: 'Dépôt et retrait', icon: Wallet },
  { id: 'documents', label: 'Documents', icon: FolderOpen },
  { id: 'releves', label: 'Relevés et attestations', icon: FileText },
  { id: 'assistance', label: 'Assistance', icon: LifeBuoy },
  { id: 'profil', label: 'Profil et sécurité', icon: UserRound },
];

const dFR = (s?: string | null) => s ? new Date(s).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
const dtFR = (s?: string | null) => s ? new Date(s).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const compact = (n: number) => Math.abs(n) >= 1e6 ? `${(n / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M` : Math.abs(n) >= 1e3 ? `${(n / 1e3).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} k` : fmt(n);

const panel = 'rounded-2xl border border-[#e6ebf1] bg-white shadow-[0_1px_2px_#0a2f5c08,0_18px_45px_-30px_#0a2f5c26]';
const eyebrow = 'mb-2.5 block text-[9px] font-[750] uppercase tracking-[1.8px] text-[#a4862a]';
const h1 = 'text-[25px] font-bold leading-[1.2] tracking-[-0.03em] text-[#0a2f5c]';
const sub = 'text-xs leading-[1.75] text-[#77818f]';
const label = 'block text-[10px] font-semibold uppercase tracking-[0.9px] text-[#5c6b7d]';
const field = 'mt-2 block w-full rounded-lg border border-[#dde5ed] bg-white px-3.5 py-3 text-xs text-[#26374d] outline-none transition-colors duration-200 placeholder:text-[#a6b2c1] focus:border-[#c9a227] focus:ring-2 focus:ring-[#c9a22729]';
const th = 'bg-[#0a2f5c] px-4 py-3.5 text-left text-[9px] font-bold uppercase tracking-[1.1px] text-white whitespace-nowrap';
const td = 'border-t border-[#eef2f6] px-4 py-3.5 text-[11px] text-[#33455c] align-middle whitespace-nowrap';
const num = '[font-variant-numeric:tabular-nums]';
const tones: Record<Tone, string> = {
  green: 'bg-[#e7f6ee] text-[#157347]',
  amber: 'bg-[#fdf6e3] text-[#8a6d1a]',
  red: 'bg-[#fdecec] text-[#b42323]',
  blue: 'bg-[#eaf1fa] text-[#1d4f86]',
  gray: 'bg-[#f1f4f8] text-[#5b6b7e]',
};

function Pill({ tone = 'gray', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.7px] ${tones[tone]}`}>{children}</span>;
}
function StatusPill({ value }: { value: string }) {
  return <Pill tone={statusTone[value] ?? 'gray'}>{status[value] ?? value}</Pill>;
}
function SectionHead({ eyebrowText, title, children, action }: { eyebrowText: string; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <span className={eyebrow}>{eyebrowText}</span>
        <h2 className={h1}>{title}</h2>
        {children && <p className={`mt-2 max-w-[720px] ${sub}`}>{children}</p>}
      </div>
      {action}
    </div>
  );
}
function EmptyState({ icon: Icon, children }: { icon: ComponentType<{ size?: number | string; className?: string }>; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <span className="flex size-11 items-center justify-center rounded-full bg-[#f1f4f8] text-[#8794a5]"><Icon size={20} /></span>
      <p className="max-w-[380px] text-[11px] leading-[1.75] text-[#8b98a7]">{children}</p>
    </div>
  );
}
function Modal({ open, onClose, eyebrowText, title, children }: { open: boolean; onClose: () => void; eyebrowText: string; title: string; children: ReactNode }) {
  return (
    <Dialog.Root open={open} onOpenChange={o => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] animate-fade-in bg-[#052142b3] backdrop-blur-[6px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[95] max-h-[90vh] w-[520px] max-w-[94vw] -translate-x-1/2 -translate-y-1/2 animate-modal-in overflow-y-auto rounded-2xl bg-white p-7 shadow-[0_30px_120px_#041a3766] max-[760px]:p-5">
          <Dialog.Close className="absolute right-4 top-4 cursor-pointer rounded-md p-1.5 text-[#8e9bad] transition-colors hover:bg-[#f1f4f8] hover:text-[#0a2f5c] focus-ring" aria-label="Fermer"><X size={18} /></Dialog.Close>
          <span className={eyebrow}>{eyebrowText}</span>
          <Dialog.Title className="mb-5 pr-8 text-[21px] font-bold leading-[1.25] tracking-[-0.02em] text-[#0a2f5c]">{title}</Dialog.Title>
          <Dialog.Description className="sr-only">Détails de l’élément sélectionné.</Dialog.Description>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
function DetailRow({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-6 border-b border-[#eef2f6] py-2.5 last:border-0">
      <span className="text-[10px] font-semibold uppercase tracking-[0.8px] text-[#8794a5]">{k}</span>
      <span className={`text-right text-[11px] font-semibold text-[#26374d] ${num}`}>{children}</span>
    </div>
  );
}
function Timeline({ steps }: { steps: { label: string; date?: string | null; state: 'done' | 'current' | 'todo' }[] }) {
  return (
    <ol className="mt-5">
      {steps.map((s, i) => (
        <li key={s.label} className="relative flex gap-3.5 pb-5 last:pb-0">
          {i < steps.length - 1 && <span className={`absolute left-[5px] top-[14px] h-full w-px ${s.state === 'todo' ? 'bg-[#e3e9f0]' : 'bg-[#c9a22766]'}`} />}
          <span className={`mt-1 size-[11px] shrink-0 rounded-full border-2 ${s.state === 'done' ? 'border-[#c9a227] bg-[#c9a227]' : s.state === 'current' ? 'border-[#c9a227] bg-white shadow-[0_0_0_3px_#c9a22729]' : 'border-[#d7dfe8] bg-white'}`} />
          <div className="min-w-0">
            <p className={`text-[11px] font-semibold leading-[1.4] ${s.state === 'todo' ? 'text-[#a6b2c1]' : 'text-[#26374d]'}`}>{s.label}</p>
            {s.date && <p className="mt-0.5 text-[9px] text-[#98a4b3]">{dtFR(s.date)}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Spark({ up, className = 'h-[25px] w-[75px]' }: { up: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 100 35" className={className} aria-hidden="true">
      <path
        d={up
          ? "M0 29L8 26L15 28L23 20L32 24L40 16L48 19L56 9L63 14L70 8L78 10L85 3L91 7L100 1"
          : "M0 3L10 7L18 4L26 13L34 10L43 20L53 15L61 24L70 21L78 29L87 25L100 33"}
        fill="none"
        stroke={up ? '#16A34A' : '#DC2626'}
        strokeWidth="2"
      />
    </svg>
  );
}

function AreaChart({ points, ariaLabel }: { points: { label: string; value: number }[]; ariaLabel: string }) {
  const [hover, setHover] = useState(-1);
  const reduce = useReducedMotion();
  const W = 640, H = 250, P = { l: 46, r: 16, t: 18, b: 32 };
  const vals = points.map(p => p.value);
  const min = Math.min(...vals, 0), max = Math.max(...vals, 1);
  const span = (max - min) || 1;
  const x = (i: number) => P.l + (i * (W - P.l - P.r)) / Math.max(points.length - 1, 1);
  const y = (v: number) => P.t + (1 - (v - min) / span) * (H - P.t - P.b);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join(' ');
  const area = `${line} L${x(points.length - 1).toFixed(1)} ${H - P.b} L${P.l} ${H - P.b} Z`;
  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover(Math.max(0, Math.min(points.length - 1, Math.round(((e.clientX - r.left - 8) / Math.max(r.width - 16, 1)) * (points.length - 1)))));
  };
  return (
    <div className="relative" onMouseMove={onMove} onMouseLeave={() => setHover(-1)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={ariaLabel}>
        <defs>
          <linearGradient id="cash-area" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#0a2f5c" stopOpacity="0.16" />
            <stop offset="1" stopColor="#0a2f5c" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map(t => {
          const v = min + span * (1 - t);
          const gy = P.t + t * (H - P.t - P.b);
          return (
            <g key={t}>
              <line x1={P.l} y1={gy} x2={W - P.r} y2={gy} stroke="#edf1f6" strokeWidth="1" />
              <text x={P.l - 8} y={gy + 3} textAnchor="end" fontSize="8" className="fill-[#a6b2c1]">{compact(v)}</text>
            </g>
          );
        })}
        <motion.path d={area} fill="url(#cash-area)" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.9, delay: 0.5 }} />
        <motion.path d={line} fill="none" stroke="#0a2f5c" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, ease: [0.2, 0.7, 0.3, 1] }} />
        {points.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p.value)} r={hover === i ? 4.5 : 2.6} fill="#fff" stroke="#c9a227" strokeWidth="2" className="transition-all duration-150" />
        ))}
        {points.length > 1 && [0, points.length - 1].map(i => (
          <text key={i} x={x(i)} y={H - 10} textAnchor={i === 0 ? 'start' : 'end'} fontSize="8" className="fill-[#a6b2c1]">{points[i].label}</text>
        ))}
      </svg>
      {hover >= 0 && points[hover] && (
        <div
          className="pointer-events-none absolute top-1 z-[2] -translate-x-1/2 animate-fade-in whitespace-nowrap rounded-lg border border-[#e6ebf1] bg-white px-3 py-2 shadow-[0_12px_35px_-12px_#0a2f5c40]"
          style={{ left: `${8 + (hover / Math.max(points.length - 1, 1)) * 84}%` }}
        >
          <p className="text-[8px] font-bold uppercase tracking-[0.8px] text-[#8794a5]">{points[hover].label}</p>
          <p className={`text-[12px] font-bold text-[#0a2f5c] ${num}`}>{fmt(points[hover].value)} FCFA</p>
        </div>
      )}
    </div>
  );
}

const donutColors = ['#0a2f5c', '#1d4f86', '#3b74ad', '#c9a227', '#7f95ad', '#5884b8', '#a4862a'];

function Donut({ segments }: { segments: { label: string; value: number }[] }) {
  const [active, setActive] = useState(-1);
  const reduce = useReducedMotion();
  const total = segments.reduce((n, s) => n + s.value, 0);
  if (total <= 0) return <EmptyState icon={ChartNoAxesCombined}>Aucune répartition à afficher : votre compte espèces et votre portefeuille sont encore vides.</EmptyState>;
  const R = 78, C = 2 * Math.PI * R;
  let offset = 0;
  const shown = active >= 0 ? segments[active] : null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-7 max-[900px]:flex-col">
      <svg viewBox="0 0 200 200" className="size-[195px] shrink-0" role="img" aria-label="Répartition du patrimoine">
        {segments.map((s, i) => {
          const frac = s.value / total;
          const start = offset;
          offset += frac;
          return (
            <motion.circle
              key={s.label}
              cx="100" cy="100" r={R} fill="none"
              stroke={donutColors[i % donutColors.length]}
              strokeWidth={active === i ? 27 : 20}
              strokeDasharray={`${Math.max(frac * C - 2, 0.5)} ${C}`}
              strokeDashoffset={-start * C}
              transform="rotate(-90 100 100)"
              className="cursor-pointer transition-[stroke-width] duration-200"
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.15 + i * 0.12 }}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(-1)}
            />
          );
        })}
        <text x="100" y="92" textAnchor="middle" fontSize="8" style={{ textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }} className="fill-[#8794a5]">{shown ? 'Part' : 'Patrimoine'}</text>
        <text x="100" y="110" textAnchor="middle" fontSize="15" fontWeight="700" className="fill-[#0a2f5c]">{shown ? `${((shown.value / total) * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %` : compact(total)}</text>
        {shown && <text x="100" y="124" textAnchor="middle" fontSize="8" className="fill-[#77818f]">{fmt(shown.value)} FCFA</text>}
      </svg>
      <ul className="flex min-w-[190px] flex-1 flex-col gap-2.5">
        {segments.map((s, i) => (
          <li
            key={s.label}
            className={`flex cursor-default items-center gap-2.5 rounded-lg px-2.5 py-1.5 transition-colors duration-150 ${active === i ? 'bg-[#f6f9fc]' : ''}`}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(-1)}
          >
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: donutColors[i % donutColors.length] }} />
            <span className="flex-1 truncate text-[11px] font-semibold text-[#33455c]">{s.label}</span>
            <span className={`text-[11px] font-bold text-[#0a2f5c] ${num}`}>{fmt(s.value)}</span>
            <span className={`w-[46px] text-right text-[10px] text-[#8794a5] ${num}`}>{((s.value / total) * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Bars({ groups }: { groups: { label: string; deposit: number; withdrawal: number }[] }) {
  const [hover, setHover] = useState(-1);
  const reduce = useReducedMotion();
  const W = 640, H = 240, P = { l: 46, r: 12, t: 20, b: 30 };
  const max = Math.max(...groups.flatMap(g => [g.deposit, g.withdrawal]), 1);
  const band = (W - P.l - P.r) / Math.max(groups.length, 1);
  const barW = Math.min(16, band / 3.4);
  const baseY = H - P.b;
  const h = (v: number) => (v / max) * (H - P.t - P.b);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Flux mensuels de dépôts et de retraits">
        {[0, 0.5, 1].map(t => {
          const v = max * (1 - t);
          const gy = P.t + t * (H - P.t - P.b);
          return (
            <g key={t}>
              <line x1={P.l} y1={gy} x2={W - P.r} y2={gy} stroke="#edf1f6" strokeWidth="1" />
              <text x={P.l - 8} y={gy + 3} textAnchor="end" fontSize="8" className="fill-[#a6b2c1]">{compact(v)}</text>
            </g>
          );
        })}
        {groups.map((g, i) => {
          const cx = P.l + band * i + band / 2;
          return (
            <g key={g.label} className="cursor-default" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(-1)}>
              <rect x={P.l + band * i} y={P.t} width={band} height={H - P.t - P.b} fill={hover === i ? '#0a2f5c08' : 'transparent'} />
              <motion.rect
                x={cx - barW - 3} width={barW} rx="3" fill="#0a2f5c"
                initial={reduce ? false : { height: 0, y: baseY }}
                animate={{ height: Math.max(h(g.deposit), 1.5), y: baseY - Math.max(h(g.deposit), 1.5) }}
                transition={{ duration: 0.7, delay: 0.1 + i * 0.07, ease: [0.2, 0.7, 0.3, 1] }}
              />
              <motion.rect
                x={cx + 3} width={barW} rx="3" fill="#c9a227"
                initial={reduce ? false : { height: 0, y: baseY }}
                animate={{ height: Math.max(h(g.withdrawal), 1.5), y: baseY - Math.max(h(g.withdrawal), 1.5) }}
                transition={{ duration: 0.7, delay: 0.16 + i * 0.07, ease: [0.2, 0.7, 0.3, 1] }}
              />
              <text x={cx} y={H - 10} textAnchor="middle" fontSize="8" style={{ textTransform: 'capitalize' }} className="fill-[#a6b2c1]">{g.label}</text>
              {hover === i && (
                <g>
                  <text x={cx - barW / 2 - 3} y={baseY - h(g.deposit) - 6} textAnchor="middle" fontSize="8" fontWeight="700" className="fill-[#0a2f5c]">{compact(g.deposit)}</text>
                  <text x={cx + barW / 2 + 3} y={baseY - h(g.withdrawal) - 6} textAnchor="middle" fontSize="8" fontWeight="700" className="fill-[#a4862a]">{compact(g.withdrawal)}</text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex items-center justify-center gap-6">
        <span className="flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[0.8px] text-[#77818f]"><span className="size-2.5 rounded-sm bg-[#0a2f5c]" /> Dépôts</span>
        <span className="flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[0.8px] text-[#77818f]"><span className="size-2.5 rounded-sm bg-[#c9a227]" /> Retraits</span>
      </div>
    </div>
  );
}

export default function Dashboard({ instrument }: { instrument?: string }) {
  const [account, setAccount] = useState<Account>();
  const [section, setSection] = useState<SectionId>(titles.some(t => t.code === instrument) ? 'ordres' : 'dashboard');
  const [desktopNav, setDesktopNav] = useState(true);
  const [mobileNav, setMobileNav] = useState(false);
  const [openMenu, setOpenMenu] = useState<'' | 'notif' | 'user'>('');
  const [notifRead, setNotifRead] = useState(false);
  const [time, setTime] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [side, setSide] = useState('buy');
  const [orderType, setOrderType] = useState('market');
  const [code, setCode] = useState(titles.some(t => t.code === instrument) ? instrument : titles[0].code);
  const [qty, setQty] = useState(1);
  const [limit, setLimit] = useState(0);
  const [requestId, setRequestId] = useState('');
  const [kind, setKind] = useState('deposit');
  const [channel, setChannel] = useState('mobile_money');
  const [provider, setProvider] = useState('');
  const [amount, setAmount] = useState('');
  const [idKind, setIdKind] = useState('identity-card');
  const [copied, setCopied] = useState(false);
  const [lastDeposit, setLastDeposit] = useState<{ serial: string; amount: number; channel: string; providerName: string } | null>(null);
  const [opModal, setOpModal] = useState<Row | null>(null);
  const [orderModal, setOrderModal] = useState<Row | null>(null);
  const [marketModal, setMarketModal] = useState(false);
  const [docModal, setDocModal] = useState<Row | null>(null);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const quote = titles.find(t => t.code === code)?.price ?? 0;
  const gross = (orderType === 'market' ? quote : limit) * qty;

  async function load(signal?: AbortSignal) {
    const r = await fetch('/api/investisseur', { signal, cache: 'no-store' });
    if (r.status === 401) { window.location.replace('/connexion'); return; }
    if (!r.ok) throw Error('Espace temporairement indisponible.');
    setAccount(await r.json());
  }
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).catch(e => { if (e.name !== 'AbortError') setMessage('Espace temporairement indisponible.'); });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const clock = () => setTime(new Date().toLocaleTimeString('fr-FR', { timeZone: 'Africa/Abidjan' }));
    clock();
    const a = setInterval(clock, 1000);
    return () => clearInterval(a);
  }, []);
  async function refresh() {
    if (refreshing) return;
    setRefreshing(true);
    try { await load(); }
    catch { setMessage('Espace temporairement indisponible.'); }
    finally { setRefreshing(false); }
  }
  useEffect(() => {
    if (!message) return;
    const a = setTimeout(() => setMessage(''), 6000);
    return () => clearTimeout(a);
  }, [message]);
  async function run(task: () => Promise<unknown>, confirmation: string, refresh = true) {
    if (busy) return;
    setBusy(true); setMessage('');
    try { await task(); setMessage(confirmation); if (refresh) await load(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Opération indisponible.'); }
    finally { setBusy(false); }
  }
  async function send(data: Record<string, unknown>) {
    const r = await fetch('/api/investisseur', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    const result = await r.json().catch(() => ({}));
    if (!r.ok) throw Error(result?.error || 'Opération indisponible.');
    return result;
  }
  async function signOut() {
    if (busy) return;
    setBusy(true);
    await authRequest('sign-out', {}).catch(() => null);
    window.location.replace('/connexion');
  }
  const logoutDialog = (
    <Modal open={confirmLogout} onClose={() => setConfirmLogout(false)} eyebrowText="Session" title="Se déconnecter de votre espace ?">
      <p className="text-xs leading-[1.75] text-[#77818f]">Vous devrez vous reconnecter pour accéder à nouveau à votre espace investisseur.</p>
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
          onClick={signOut}>
          <LogOut size={14} /> {busy ? 'Déconnexion…' : 'Se déconnecter'}
        </button>
      </div>
    </Modal>
  );
  function toggleNav() {
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) setMobileNav(v => !v);
    else setDesktopNav(v => !v);
  }
  function copySerial(v: string) {
    navigator.clipboard?.writeText(v).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }).catch(() => {});
  }
  const form = (callback: (data: FormData) => void) => (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); callback(new FormData(event.currentTarget));
  };

  const derived = useMemo(() => {
    const marketPrice = (c: string) => titles.find(t => t.code === c)?.price ?? 0;
    const cash = Number(account?.wallet.available) || 0;
    const reserved = Number(account?.wallet.reserved) || 0;
    const positions = (account?.positions ?? []).map(p => {
      const quantity = Number(p.available) + Number(p.reserved);
      const price = marketPrice(p.code);
      return { code: p.code, available: Number(p.available), reserved: Number(p.reserved), price, value: quantity * price };
    });
    const positionsValue = positions.reduce((n, p) => n + p.value, 0);
    const ops = [...(account?.operations ?? [])].sort((a, b) => String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')));
    let cum = 0;
    const cashPoints: { label: string; value: number }[] = [{ label: 'Ouverture', value: 0 }];
    for (const o of ops) {
      const amt = Number(o.amount) || 0;
      if (o.kind === 'deposit' && ['completed', 'executed'].includes(o.status)) cum += amt;
      if (o.kind === 'withdrawal' && ['completed', 'executed'].includes(o.status)) cum -= amt;
      if (amt) cashPoints.push({ label: dFR(o.created_at), value: Math.max(cum, 0) });
    }
    const flowPoints = cashPoints.length > 12 ? [cashPoints[0], ...cashPoints.slice(-11)] : cashPoints;
    const now = new Date();
    const months: { key: string; label: string; deposit: number; withdrawal: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleDateString('fr-FR', { month: 'short' }), deposit: 0, withdrawal: 0 });
    }
    for (const o of ops) {
      if (o.kind !== 'deposit' && o.kind !== 'withdrawal') continue;
      if (!o.created_at) continue;
      const d = new Date(o.created_at);
      const m = months.find(mo => mo.key === `${d.getFullYear()}-${d.getMonth()}`);
      if (!m) continue;
      const amt = Number(o.amount) || 0;
      if (o.kind === 'deposit') m.deposit += amt; else m.withdrawal += amt;
    }
    const donut = [
      { label: 'Espèces disponibles', value: cash },
      ...positions.map(p => ({ label: p.code, value: p.value })),
    ].filter(s => s.value > 0);
    return { cash, reserved, positions, positionsValue, total: cash + reserved + positionsValue, flowPoints, months, donut };
  }, [account]);

  const notifications = useMemo(() => {
    if (!account) return [];
    const list: { id: string; tone: Tone; title: string; body: string; section: SectionId }[] = [];
    if (!account.activated) list.push({ id: 'activation', tone: 'amber', title: 'Activation du compte', body: 'Effectuez votre dépôt d’activation de 100 000 FCFA pour investir.', section: 'operations' });
    const kyc = account.profile?.kyc_status ?? 'draft';
    if (kyc === 'rejected') list.push({ id: 'kyc', tone: 'red', title: 'Dossier refusé', body: 'Votre dossier a été refusé. Déposez des pièces conformes.', section: 'documents' });
    else if (kyc === 'submitted' || kyc === 'pending') list.push({ id: 'kyc', tone: 'blue', title: 'Dossier en cours de contrôle', body: 'Vos pièces sont en cours de vérification par nos équipes.', section: 'documents' });
    const pendingOrders = account.orders.filter(o => o.status === 'pending');
    if (pendingOrders.length) list.push({ id: 'orders', tone: 'blue', title: `${pendingOrders.length} ordre(s) en cours`, body: 'Suivez l’exécution de vos ordres depuis le portefeuille.', section: 'ordres' });
    const pendingOps = account.operations.filter(o => o.kind === 'deposit' && o.status === 'pending');
    if (pendingOps.length) list.push({ id: 'ops', tone: 'amber', title: `${pendingOps.length} dépôt(s) à confirmer`, body: 'Transmettez le numéro de série à votre agent sur WhatsApp.', section: 'operations' });
    return list;
  }, [account]);
  const notifCount = notifRead ? 0 : notifications.length;

  const kycStatus = account?.profile?.kyc_status ?? 'draft';
  if (!account) return (
    <div className="flex min-h-[calc(100vh-43px)] flex-col items-center justify-center gap-4 bg-[#f3f5f8] px-6" role="status">
      <img src="/logo-bvrm.jpg" alt="" className="size-12 animate-pulse rounded-full object-contain" />
      <p className="text-xs text-[#77818f]">{message || 'Chargement de votre espace…'}</p>
    </div>
  );
  if (!account.profile?.registration_complete) return (
    <div className="min-h-[calc(100vh-43px)] bg-[#f3f5f8] px-5 pb-[80px] pt-[30px]">
      <p role="status" aria-live="polite" className={`mx-auto max-w-[680px] ${sub}`}>{message}</p>
      <section className={`${panel} mx-auto mt-5 max-w-[680px] p-8 max-[760px]:p-5`} id="finalisation">
        <span className={eyebrow}>Dernière étape</span>
        <h2 className={h1}>Finalisez l’ouverture de votre compte</h2>
        <p className={`mt-2.5 ${sub}`}>Déposez une pièce d’identité. Une fois enregistrée, elle rejoint votre dossier et votre espace s’ouvre.</p>
        <form className="mt-6" onSubmit={form(v => run(async () => {
          v.set('action', 'onboarding');
          const r = await fetch('/api/investisseur/documents', { method: 'POST', body: v });
          const result = await r.json().catch(() => null);
          if (!r.ok || result?.onboardingComplete !== true) throw Error(result?.error || 'Le dépôt n’a pas pu être confirmé. Réessayez.');
        }, 'Pièce déposée : ouverture finalisée. Ouverture de votre espace…'))}>
          <div className="grid gap-x-5 gap-y-4 md:grid-cols-2">
            <label className={label}>Prénoms<input className={field} name="firstName" required minLength={1} maxLength={80} placeholder="Vos prénoms" defaultValue={account.profile?.first_name ?? account.name?.split(/\s+/)[0] ?? ''} /></label>
            <label className={label}>Nom<input className={field} name="lastName" required minLength={1} maxLength={80} placeholder="Votre nom de famille" defaultValue={account.profile?.last_name ?? account.name?.split(/\s+/).slice(1).join(' ')} /></label>
            <label className={label}>Pays de résidence<select className={field} name="country" defaultValue={account.profile?.country_code ?? 'CI'} required>{Object.entries(countries).map(([key, countryLabel]) => <option key={key} value={key}>{countryLabel}</option>)}</select></label>
            <label className={label}>Téléphone au format international<input className={field} name="phone" type="tel" required pattern="\+[1-9][0-9]{7,14}" maxLength={16} placeholder="+225…" defaultValue={account.profile?.phone ?? '+225'} /></label>
            <label className={label}>Type de pièce d’identité<select className={field} name="kind" value={idKind} onChange={e => setIdKind(e.target.value)} required>{['identity-card', 'passport', 'residence-card'].map(key => <option key={key} value={key}>{kinds[key]}</option>)}</select></label>
            <label className={label}>Photo du recto<input className={field} name="frontFile" type="file" required accept="image/jpeg,image/png" /></label>
            {idKind !== 'passport' && <label className={label}>Photo du verso<input className={field} name="backFile" type="file" required accept="image/jpeg,image/png" /></label>}
          </div>
          <small className="mt-4 block text-[11px] leading-[1.7] text-[#8b98a7]">Le passeport ne comporte qu’une photo ; la CNI et la carte de séjour exigent le recto et le verso.</small>
          <Button className="mt-6" type="submit" disabled={busy}>Finaliser mon inscription</Button>
        </form>
        <button className="mt-5 flex cursor-pointer items-center gap-2 text-[11px] font-bold text-[#0a2f5c] disabled:cursor-not-allowed disabled:opacity-40" disabled={busy} onClick={() => setConfirmLogout(true)}><LogOut size={14} /> Se déconnecter</button>
      </section>
      {logoutDialog}
    </div>
  );

  const current = sections.find(s => s.id === section);
  const avatarInitials = (account.profile.full_name ?? account.email).split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const pendingOrders = account.orders.filter(o => o.status === 'pending');
  const heldTitles = derived.positions.reduce((n, p) => n + p.available + p.reserved, 0);
  const minDeposit = account.activated ? 10000 : 100000;

  return (
    <div className="min-h-[calc(100vh-43px)] bg-[#f3f5f8]">
      <aside
        className={`fixed bottom-0 left-0 top-[100px] z-[70] flex w-[272px] flex-col gap-1 overflow-y-auto border-r border-[#123f70] bg-[linear-gradient(172deg,#07234a_0%,#0a2f5c_62%,#0c3c6d_100%)] pb-5 pt-5 text-[#e8eef5] transition-all duration-300 ease-[cubic-bezier(0.2,0.7,0.3,1)] lg:top-[107px] ${mobileNav ? 'translate-x-0 shadow-[0_25px_70px_#041a3780]' : '-translate-x-full'} ${desktopNav ? 'lg:translate-x-0' : 'lg:w-[84px]'}`}
        aria-label="Navigation de l’espace investisseur"
      >
        <div className={`mb-3 flex flex-col gap-1.5 border-b border-[#ffffff1f] px-5 pb-5 ${desktopNav ? '' : 'lg:items-center lg:px-2'}`}>
          <span className={`flex items-center gap-3 ${desktopNav ? '' : 'lg:justify-center'}`}>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#c9a227] text-[13px] font-bold text-[#102f52]">{avatarInitials}</span>
            <span className={`min-w-0 ${desktopNav ? '' : 'lg:hidden'}`}>
              <strong className="block truncate text-[13px] leading-[1.3]">{account.profile.full_name}</strong>
              <small className="block truncate text-[10px] text-[#91a7be]">{account.email}</small>
            </span>
          </span>
          <span className={desktopNav ? '' : 'lg:hidden'}>
            <span className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.7px] ${kycBadgeStyles[kycStatus] ?? 'bg-[#f1f4f8] text-[#5b6b7e]'}`}>Dossier : {status[kycStatus] ?? kycStatus}</span>
          </span>
        </div>
        <nav className="flex flex-col gap-1 px-3" aria-label="Sections">
          {sections.map(({ id, label: sectionLabel, icon: Icon }) => (
            <button
              key={id}
              title={sectionLabel}
              className={`flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-[11px] text-left text-xs font-semibold leading-[1.35] transition-all duration-200 focus-ring ${desktopNav ? '' : 'lg:justify-center lg:px-0'} ${id === section ? 'bg-[#c9a227] text-[#102f52] shadow-[0_6px_18px_-8px_#c9a227aa]' : 'text-[#c8d6e5] hover:bg-[#ffffff14] hover:text-white'}`}
              onClick={() => { setSection(id); setMobileNav(false); }}
              aria-current={id === section ? 'page' : undefined}
            >
              <Icon size={17} className="shrink-0" />
              <span className={desktopNav ? '' : 'lg:hidden'}>{sectionLabel}</span>
              {id === 'ordres' && pendingOrders.length > 0 && desktopNav && (
                <span className="ml-auto rounded-full bg-[#dc2626] px-1.5 py-0.5 text-[9px] font-bold text-white">{pendingOrders.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="mt-auto px-3 pt-4">
          <button
            title="Se déconnecter"
            className={`flex w-full cursor-pointer items-center gap-3 rounded-lg border border-[#ffffff2e] px-3 py-[11px] text-[11px] font-bold text-[#c8d6e5] transition-colors duration-200 hover:bg-[#ffffff14] hover:text-white focus-ring disabled:cursor-not-allowed disabled:opacity-40 ${desktopNav ? '' : 'lg:justify-center lg:px-0'}`}
            disabled={busy}
            onClick={() => setConfirmLogout(true)}
          >
            <LogOut size={15} className="shrink-0" /> <span className={desktopNav ? '' : 'lg:hidden'}>Se déconnecter</span>
          </button>
        </div>
      </aside>
      {mobileNav && <button className="fixed inset-0 z-[65] cursor-pointer bg-[#05214266] backdrop-blur-[2px] lg:hidden" aria-label="Fermer le menu" onClick={() => setMobileNav(false)} />}

      <header className="sticky top-9 z-[60] flex h-16 items-center gap-2.5 border-b border-[#e6ebf1] bg-white/92 px-4 backdrop-blur-md lg:top-[43px] lg:px-7">
        <button
          className="flex cursor-pointer items-center justify-center rounded-lg border border-[#e2e8f0] bg-white p-2.5 text-[#0a2f5c] transition-colors duration-150 hover:bg-[#f6f9fc] focus-ring"
          aria-label={mobileNav ? 'Fermer le menu' : 'Ouvrir le menu'}
          aria-expanded={mobileNav || desktopNav}
          onClick={toggleNav}
        >
          <Menu size={19} />
        </button>
        <span className="hidden h-6 w-px bg-[#e6ebf1] lg:block" />
        <div className="flex min-w-0 items-center gap-2.5">
          <img src="/logo-bvrm.jpg" alt="Logo BVRM Investissement" className="size-9 shrink-0 rounded-full object-contain" />
          <div className="hidden min-w-0 leading-tight sm:block">
            <strong className="block truncate text-[13px] font-bold tracking-[0.4px] text-[#0a2f5c]">Espace Investisseur</strong>
            <small className="block text-[9px] font-semibold uppercase tracking-[1.4px] text-[#a4862a]">{current?.label}</small>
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
              aria-label="Notifications"
              aria-expanded={openMenu === 'notif'}
              onClick={() => setOpenMenu(openMenu === 'notif' ? '' : 'notif')}
            >
              <Bell size={17} />
              {notifCount > 0 && <span className="absolute -right-1 -top-1 flex size-[17px] items-center justify-center rounded-full bg-[#dc2626] text-[8px] font-bold text-white">{notifCount}</span>}
            </button>
            {openMenu === 'notif' && (
              <>
                <button className="fixed inset-0 z-[75] cursor-default" aria-label="Fermer les notifications" onClick={() => setOpenMenu('')} />
                <div className="absolute right-0 top-[calc(100%+12px)] z-[80] w-[380px] max-w-[calc(100vw-24px)] animate-slide-down overflow-hidden rounded-xl border border-[#e6ebf1] bg-white shadow-[0_25px_70px_#0a2f5c2e]">
                  <div className="flex items-center justify-between border-b border-[#eef2f6] px-4 py-3">
                    <strong className="text-[11px] font-bold uppercase tracking-[1px] text-[#0a2f5c]">Notifications</strong>
                    {notifCount > 0 && <button className="cursor-pointer text-[10px] font-semibold text-[#a4862a] hover:underline focus-ring" onClick={() => setNotifRead(true)}>Tout marquer comme lu</button>}
                  </div>
                  {notifications.length ? (
                    <ul className="max-h-[320px] overflow-y-auto">
                      {notifications.map(n => (
                        <li key={n.id}>
                          <button
                            className="flex w-full cursor-pointer items-start gap-3 border-b border-[#f1f4f8] px-4 py-3.5 text-left transition-colors hover:bg-[#f6f9fc] focus-ring"
                            onClick={() => { setSection(n.section); setOpenMenu(''); }}
                          >
                            <span className={`mt-0.5 size-2 shrink-0 rounded-full ${n.tone === 'red' ? 'bg-[#dc2626]' : n.tone === 'amber' ? 'bg-[#c9a227]' : 'bg-[#3973b8]'}`} />
                            <span className="min-w-0">
                              <strong className="block text-[11px] font-bold text-[#26374d]">{n.title}</strong>
                              <span className="mt-0.5 block text-[10px] leading-[1.6] text-[#77818f]">{n.body}</span>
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
              onClick={() => setOpenMenu(openMenu === 'user' ? '' : 'user')}
            >
              <span className="flex size-8 items-center justify-center rounded-full bg-[#0a2f5c] text-[10px] font-bold text-[#e0c46c]">{avatarInitials}</span>
              <span className="hidden min-w-0 text-left leading-tight sm:block">
                <strong className="block max-w-[130px] truncate text-[11px] font-bold text-[#26374d]">{account.profile.full_name}</strong>
                <small className="block text-[9px] text-[#8794a5]">{account.activated ? 'Compte activé' : 'Compte non activé'}</small>
              </span>
            </button>
            {openMenu === 'user' && (
              <>
                <button className="fixed inset-0 z-[75] cursor-default" aria-label="Fermer le menu du compte" onClick={() => setOpenMenu('')} />
                <div className="absolute right-0 top-[calc(100%+12px)] z-[80] w-[290px] max-w-[calc(100vw-24px)] animate-slide-down overflow-hidden rounded-xl border border-[#e6ebf1] bg-white shadow-[0_25px_70px_#0a2f5c2e]">
                  <div className="border-b border-[#eef2f6] px-4 py-4">
                    <strong className="block truncate text-[12px] font-bold text-[#0a2f5c]">{account.profile.full_name}</strong>
                    <small className="mt-0.5 block truncate text-[10px] text-[#8794a5]">{account.email}</small>
                    <span className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.7px] ${kycBadgeStyles[kycStatus] ?? 'bg-[#f1f4f8] text-[#5b6b7e]'}`}><BadgeCheck size={11} /> Dossier : {status[kycStatus] ?? kycStatus}</span>
                  </div>
                  <div className="p-1.5">
                    <button className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[11px] font-semibold text-[#33455c] transition-colors hover:bg-[#f6f9fc] focus-ring" onClick={() => { setSection('profil'); setOpenMenu(''); }}>
                      <UserRound size={15} className="text-[#8794a5]" /> Profil et sécurité
                    </button>
                    <button className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[11px] font-semibold text-[#b42323] transition-colors hover:bg-[#fdecec] focus-ring disabled:cursor-not-allowed disabled:opacity-40" disabled={busy} onClick={() => { setOpenMenu(''); setConfirmLogout(true); }}>
                      <LogOut size={15} /> Se déconnecter
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <div className={`flex min-w-0 max-w-[1240px] flex-col gap-6 px-4 pb-[70px] pt-6 transition-[margin] duration-300 ease-[cubic-bezier(0.2,0.7,0.3,1)] lg:px-8 ${desktopNav ? 'lg:ml-[272px]' : 'lg:ml-[84px]'}`}>
        {message && (
          <p role="status" aria-live="polite" className="flex animate-fade-in items-center gap-2.5 rounded-xl border border-[#dbe5ee] bg-white px-4 py-3 text-[11px] font-semibold text-[#0a2f5c] shadow-[0_10px_35px_-18px_#0a2f5c40]">
            <ShieldCheck size={16} className="shrink-0 text-[#157347]" /> {message}
            <button className="ml-auto cursor-pointer text-[#8e9bad] hover:text-[#0a2f5c]" onClick={() => setMessage('')} aria-label="Fermer"><X size={15} /></button>
          </p>
        )}

        {section === 'dashboard' && (() => {
          const donutEmpty = derived.donut.length === 0;
          const flowEmpty = derived.flowPoints.length < 2;
          return <>
            <section className="relative overflow-hidden rounded-2xl bg-[linear-gradient(118deg,#07234a_0%,#0a2f5c_55%,#0d4276_100%)] text-white shadow-[0_25px_60px_-30px_#07234acc]">
              <div className="relative flex flex-wrap items-stretch justify-between gap-8 p-7 max-[900px]:flex-col max-[900px]:gap-6 max-[900px]:p-6">
                <div aria-hidden className="pointer-events-none absolute right-[-120px] top-[-190px] h-[560px] w-[460px] rotate-[28deg] rounded-[45%] border border-[#ffffff08]" />
                <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(#ffffff04_1px,transparent_1px),linear-gradient(90deg,#ffffff04_1px,transparent_1px)] bg-[size:44px_44px] [mask-image:linear-gradient(to_right,transparent,#000)]" />
                <div className="relative min-w-0">
                  <span className="mb-2 block text-[9px] font-[750] uppercase tracking-[1.8px] text-[#e0c46c]">Solde disponible</span>
                  <p className={`text-[44px] font-bold leading-[1.05] tracking-[-0.02em] max-[760px]:text-[34px] ${num}`}>
                    <CountNumber text={`${fmt(derived.cash)} FCFA`} />
                  </p>
                  <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-[#b3c2d3]">
                    <span>Montant réservé : <strong className={`font-semibold text-[#e1e8ef] ${num}`}>{fmt(derived.reserved)} FCFA</strong></span>
                    <span>Valeur des titres : <strong className={`font-semibold text-[#e1e8ef] ${num}`}>{fmt(derived.positionsValue)} FCFA</strong></span>
                  </p>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <Button onClick={() => setSection('operations')}>Déposer / Retirer <ArrowUpRight size={15} /></Button>
                    <button className="inline-flex cursor-pointer items-center justify-center gap-2.5 rounded-md border border-[#ffffff3d] px-[21px] py-[14px] text-xs font-[750] text-[#e8eef5] transition-colors duration-200 hover:bg-[#ffffff14] focus-ring" onClick={() => setSection('ordres')}>Passer un ordre</button>
                  </div>
                </div>
                <div className="relative flex flex-wrap content-center gap-3">
                  {[
                    { k: 'Patrimoine total', v: `${fmt(derived.total)} FCFA` },
                    { k: 'Titres détenus', v: fmt(heldTitles) },
                    { k: 'Ordres en cours', v: String(pendingOrders.length) },
                    { k: 'Demandes d’opération', v: String(account.operations.length) },
                  ].map(s => (
                    <div key={s.k} className="min-w-[150px] flex-1 rounded-xl border border-[#ffffff1f] bg-[#ffffff0d] px-4 py-3.5 backdrop-blur-[2px]">
                      <small className="block text-[8px] font-bold uppercase tracking-[1.2px] text-[#8fa6bf]">{s.k}</small>
                      <b className={`mt-1 block text-[16px] font-bold leading-[1.2] text-white ${num}`}>{s.v}</b>
                    </div>
                  ))}
                </div>
              </div>
            </section>
            {!account.activated && (
              <section className={`${panel} flex flex-wrap items-center justify-between gap-4 border-l-4 border-l-[#c9a227] p-6`}>
                <div>
                  <h2 className="text-[15px] font-bold text-[#0a2f5c]">Activation de votre compte</h2>
                  <p className={`mt-1.5 max-w-[640px] ${sub}`}>Déposez au moins <strong>100 000 FCFA</strong> puis envoyez le numéro de série généré à votre agent sur WhatsApp. Votre compte sera activé dès la confirmation de l’agent.</p>
                </div>
                <Button onClick={() => setSection('operations')}>Effectuer mon dépôt d’activation</Button>
              </section>
            )}
            <div className="grid gap-5 xl:grid-cols-3">
              <section className={`${panel} p-6 xl:col-span-2`}>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className={eyebrow}>Trésorerie</span>
                    <h3 className="text-[16px] font-bold text-[#0a2f5c]">Évolution de votre solde crédité</h3>
                  </div>
                  <span className="rounded-full border border-[#dbede2] bg-[#eff8f2] px-3 py-1 text-[9px] font-semibold text-[#36865a]">Données réelles de votre compte</span>
                </div>
                {flowEmpty ? <EmptyState icon={Activity}>Le graphique apparaîtra dès votre premier dépôt crédité par votre agent.</EmptyState>
                  : <AreaChart points={derived.flowPoints} ariaLabel="Évolution du solde crédité de votre compte" />}
              </section>
              <section className={`${panel} p-6`}>
                <span className={eyebrow}>Allocation</span>
                <h3 className="mb-4 text-[16px] font-bold text-[#0a2f5c]">Répartition du patrimoine</h3>
                {donutEmpty ? <EmptyState icon={ChartNoAxesCombined}>Aucune répartition à afficher : votre compte espèces et votre portefeuille sont encore vides.</EmptyState> : <Donut segments={derived.donut} />}
              </section>
            </div>
            <section className={`${panel} p-6`}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className={eyebrow}>Activité</span>
                  <h3 className="text-[16px] font-bold text-[#0a2f5c]">Flux mensuels — dépôts et retraits</h3>
                </div>
                <span className="text-[9px] font-semibold uppercase tracking-[1px] text-[#8794a5]">6 derniers mois</span>
              </div>
              <Bars groups={derived.months} />
            </section>
            <section className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-3 px-6 pb-2 pt-6">
                <div>
                  <span className={eyebrow}>Mouvements</span>
                  <h3 className="text-[16px] font-bold text-[#0a2f5c]">Dernières opérations</h3>
                </div>
                <button className="flex cursor-pointer items-center gap-1.5 text-[10px] font-bold text-[#0a2f5c] transition-colors hover:text-[#a4862a] focus-ring" onClick={() => setSection('operations')}>
                  Voir tout l’historique <ChevronRight size={13} />
                </button>
              </div>
              {account.operations.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr>{['Date', 'Opération', 'Canal', 'Montant', 'Statut', ''].map(h => <th key={h} className={th}>{h}</th>)}</tr>
                    </thead>
                    <tbody>
                      {account.operations.slice(0, 6).map(o => (
                        <tr key={o.id} className="cursor-pointer transition-colors duration-150 hover:bg-[#f6f9fc]" onClick={() => { setSection('operations'); setOpModal(o); }}>
                          <td className={`${td} ${num}`}>{dtFR(o.created_at)}</td>
                          <td className={td}><span className="font-bold text-[#0a2f5c]">{opLabel(o)}</span>{o.serial_code && <small className="ml-2 text-[9px] text-[#98a4b3]">{o.serial_code}</small>}</td>
                          <td className={td}>{o.kind === 'certificate' ? '—' : `${channelLabel(o.channel ?? '')}${o.provider ? ` · ${providerLabel(account.providers, o.provider)}` : ''}`}</td>
                          <td className={`${td} font-bold text-[#0a2f5c] ${num}`}>{o.amount ? `${fmt(Number(o.amount))} FCFA` : '—'}</td>
                          <td className={td}><Pill tone={o.kind === 'deposit' && o.status === 'pending' ? 'amber' : statusTone[o.status] ?? 'gray'}>{opStatus(o)}</Pill></td>
                          <td className={`${td} text-right`}><Eye size={14} className="ml-auto text-[#a6b2c1]" /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <EmptyState icon={Wallet}>Aucune opération enregistrée. Vos dépôts, retraits et demandes d’attestation apparaîtront ici.</EmptyState>}
            </section>
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              {[
                { icon: TrendingUp, label: 'Passer un ordre', target: 'ordres' as SectionId },
                { icon: Wallet, label: 'Recharger mon compte', target: 'operations' as SectionId },
                { icon: FolderOpen, label: 'Déposer une pièce', target: 'documents' as SectionId },
                { icon: Download, label: 'Télécharger mon relevé', target: 'releves' as SectionId },
              ].map(a => (
                <button key={a.label} className="group flex cursor-pointer flex-col items-start gap-3 rounded-2xl border border-[#e6ebf1] bg-white p-5 text-left shadow-[0_1px_2px_#0a2f5c08] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#c9a22766] hover:shadow-[0_16px_40px_-20px_#0a2f5c40] focus-ring" onClick={() => setSection(a.target)}>
                  <span className="flex size-10 items-center justify-center rounded-full bg-[#eef2f7] text-[#0a2f5c] transition-colors duration-200 group-hover:bg-[#c9a227] group-hover:text-[#102f52]"><a.icon size={18} /></span>
                  <span className="flex items-center gap-1.5 text-[11px] font-bold text-[#26374d]">{a.label} <ArrowUpRight size={13} className="text-[#a4862a] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" /></span>
                </button>
              ))}
            </div>
          </>;
        })()}

        {section === 'ordres' && <>
          <SectionHead eyebrowText="Portefeuille & négociation" title="Ordres et portefeuille">
            Suivez vos lignes, valorisez votre portefeuille et transmettez vos ordres sur la BRVM.
          </SectionHead>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              { k: 'Espèces disponibles', v: `${fmt(derived.cash)} FCFA`, icon: Wallet },
              { k: 'Montant réservé', v: `${fmt(derived.reserved)} FCFA`, icon: LockKeyhole },
              { k: 'Valorisation titres', v: `${fmt(derived.positionsValue)} FCFA`, icon: ChartNoAxesCombined },
            ].map(s => (
              <div key={s.k} className={`${panel} flex items-center gap-4 p-5`}>
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#eef2f7] text-[#0a2f5c]"><s.icon size={19} /></span>
                <div className="min-w-0">
                  <small className="block text-[9px] font-bold uppercase tracking-[1.1px] text-[#8794a5]">{s.k}</small>
                  <b className={`mt-0.5 block truncate text-[17px] font-bold text-[#0a2f5c] ${num}`}>{s.v}</b>
                </div>
              </div>
            ))}
          </div>
          <section className={panel}>
            <div className="px-6 pb-2 pt-6">
              <span className={eyebrow}>Lignes détenues</span>
              <h3 className="text-[16px] font-bold text-[#0a2f5c]">Mon portefeuille</h3>
            </div>
            {derived.positions.length ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead><tr>{['Titre', 'Disponible', 'Réservé', 'Cours marché', 'Valorisation', 'Poids'].map(h => <th key={h} className={th}>{h}</th>)}</tr></thead>
                  <tbody>
                    {derived.positions.map(p => (
                      <tr key={p.code} className="transition-colors hover:bg-[#f6f9fc]">
                        <td className={`${td} font-bold text-[#0a2f5c]`}>{p.code}</td>
                        <td className={`${td} ${num}`}>{p.available}</td>
                        <td className={`${td} ${num}`}>{p.reserved}</td>
                        <td className={`${td} ${num}`}>{fmt(p.price)} FCFA</td>
                        <td className={`${td} font-bold text-[#0a2f5c] ${num}`}>{fmt(p.value)} FCFA</td>
                        <td className={`${td} ${num}`}>{derived.positionsValue ? `${((p.value / derived.positionsValue) * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState icon={TrendingUp}>Aucun titre détenu. Vos lignes apparaîtront ici après exécution de vos ordres.</EmptyState>}
          </section>
          {/* Ancien formulaire « Passer un ordre », conservé pour un usage ultérieur.
          <section className={panel}>
              <div className="px-6 pb-2 pt-6">
                <span className={eyebrow}>Négociation</span>
                <h3 className="text-[16px] font-bold text-[#0a2f5c]">Passer un ordre</h3>
              </div>
              <div className="p-6 pt-3">
                {!account.activated ? (
                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#ecdfa8] bg-[#fdf6e3] px-5 py-4">
                    <p className="max-w-[640px] text-[11px] leading-[1.7] text-[#6d5a1c]">Votre compte doit être activé (dépôt d’activation de 100 000 FCFA minimum, à envoyer à votre agent) avant de passer un ordre.</p>
                    <Button onClick={() => setSection('operations')}>Activer mon compte</Button>
                  </div>
                ) : (
                  <form className="grid gap-5 lg:grid-cols-[1fr_300px]" onChange={() => setRequestId('')} onSubmit={form(() => {
                    const id = requestId || crypto.randomUUID();
                    setRequestId(id);
                    run(async () => { await send({ action: 'order', requestId: id, code, side, orderType, quantity: qty, limit }); setRequestId(''); }, 'Ordre enregistré.');
                  })}>
                    <div className="flex flex-col gap-4">
                      <div className="grid grid-cols-2 gap-2">
                        <button type="button" className={`cursor-pointer rounded-lg border px-4 py-3 text-[11px] font-bold transition-all duration-150 focus-ring ${side === 'buy' ? 'border-[#157347] bg-[#e7f6ee] text-[#157347]' : 'border-[#dde5ed] bg-white text-[#5c6b7d] hover:bg-[#f6f9fc]'}`} onClick={() => setSide('buy')}><ArrowDownLeft size={13} className="mr-1.5 inline" /> Acheter</button>
                        <button type="button" className={`cursor-pointer rounded-lg border px-4 py-3 text-[11px] font-bold transition-all duration-150 focus-ring ${side === 'sell' ? 'border-[#b42323] bg-[#fdecec] text-[#b42323]' : 'border-[#dde5ed] bg-white text-[#5c6b7d] hover:bg-[#f6f9fc]'}`} onClick={() => setSide('sell')}><ArrowUpRight size={13} className="mr-1.5 inline" /> Vendre</button>
                      </div>
                      <label className={label}>Titre<select className={field} value={code} onChange={e => setCode(e.target.value)}>{titles.map(t => <option key={t.code} value={t.code}>{t.code} · {t.name}</option>)}</select></label>
                      <label className={label}>Type d’ordre<select className={field} value={orderType} onChange={e => setOrderType(e.target.value)}><option value="market">Au marché</option><option value="limit">À cours limité</option></select></label>
                      {orderType === 'limit' && <label className={label}>Cours limite en FCFA<input className={field} type="number" min="0.01" max="100000000" step="0.01" required value={limit || ''} onChange={e => setLimit(Number(e.target.value))} /></label>}
                      <label className={label}>Quantité<input className={field} type="number" required min={1} max={100000} value={qty || ''} onChange={e => setQty(Number(e.target.value))} /></label>
                    </div>
                    <div className="flex h-fit flex-col gap-3 rounded-xl border border-[#e6ebf1] bg-[#f8fafc] p-5">
                      <small className="text-[9px] font-bold uppercase tracking-[1.2px] text-[#8794a5]">Récapitulatif</small>
                      <div className="flex justify-between text-[11px] text-[#5c6b7d]"><span>Sens</span><strong className="text-[#26374d]">{side === 'buy' ? 'Achat' : 'Vente'}</strong></div>
                      <div className="flex justify-between text-[11px] text-[#5c6b7d]"><span>Cours</span><strong className={`${num} text-[#26374d]`}>{fmt(orderType === 'market' ? quote : limit || quote)} FCFA</strong></div>
                      <div className="flex justify-between text-[11px] text-[#5c6b7d]"><span>Montant brut</span><strong className={`${num} text-[#26374d]`}>{fmt(gross)} FCFA</strong></div>
                      <div className="flex justify-between text-[11px] text-[#5c6b7d]"><span>Frais estimés (1,30 %)</span><strong className={`${num} text-[#26374d]`}>{fmt(gross * 0.013)} FCFA</strong></div>
                      <div className="mt-1 flex justify-between border-t border-[#e6ebf1] pt-3 text-[12px] font-bold text-[#0a2f5c]"><span>Total estimé</span><span className={num}>{fmt(gross * 1.013)} FCFA</span></div>
                      <Button type="submit" disabled={busy}>Valider l’ordre</Button>
                      <small className="text-[9px] leading-[1.6] text-[#98a4b3]">Ordre transmis à la salle de marché après contrôle. Annulation possible tant qu’il est en attente.</small>
                    </div>
                  </form>
                )}
              </div>
            </section>
          Fin du formulaire conservé */}
          <section className={panel}>
            <div className="px-6 pb-2 pt-6">
              <span className={eyebrow}>Négociation</span>
              <h3 className="text-[16px] font-bold text-[#0a2f5c]">Le marché en direct</h3>
              <p className={`mt-1.5 ${sub}`}>Sélectionnez une valeur depuis ses 7 derniers jours pour l’acheter ou la vendre, en visualisant concrètement ce que vous négociez.</p>
            </div>
            {!account.activated ? (
              <div className="mx-6 mb-6 mt-3 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#ecdfa8] bg-[#fdf6e3] px-5 py-4">
                <p className="max-w-[640px] text-[11px] leading-[1.7] text-[#6d5a1c]">Votre compte doit être activé (dépôt d'activation de 100 000 FCFA minimum, à envoyer à votre agent) avant de passer un ordre.</p>
                <Button onClick={() => setSection('operations')}>Activer mon compte</Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead><tr>{['Valeur', 'Secteur', 'Dernier cours', 'Variation', '7 derniers jours', ''].map(h => <th key={h} className={th}>{h}</th>)}</tr></thead>
                  <tbody>
                    {stocks.map(s => (
                      <tr key={s.code} className="transition-colors hover:bg-[#f6f9fc]">
                        <td className={`${td} font-bold text-[#0a2f5c]`}>
                          {s.code}
                          <small className="mt-0.5 block text-[9px] font-normal text-[#98a3b2]">{s.name} · {s.country}</small>
                        </td>
                        <td className={td}>{s.sector}</td>
                        <td className={`${td} ${num}`}>{fmt(s.price)} FCFA</td>
                        <td className={td}><Pill tone={s.change > 0 ? 'green' : s.change < 0 ? 'red' : 'gray'}>{variation(s.change)}</Pill></td>
                        <td className={td}><Spark up={s.change >= 0} /></td>
                        <td className={`${td} text-right`}>
                          <button className="flex size-[26px] cursor-pointer items-center justify-center rounded-[5px] border border-[#e4eaf0] text-[#8b9bad] transition-colors hover:bg-[#0a2f5c] hover:text-white focus-ring" aria-label={`Négocier ${s.name}`} onClick={() => { setCode(s.code); setSide('buy'); setOrderType('market'); setQty(1); setLimit(0); setMarketModal(true); }}><Plus size={15} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <Modal open={marketModal} onClose={() => setMarketModal(false)} eyebrowText="Négociation" title={titles.find(t => t.code === code)?.name ?? code}>
            <p className="-mt-3 text-[11px] text-[#77818f]">{code} · {fmt(quote)} FCFA par titre</p>
            <div className="my-5 grid grid-cols-2 gap-2">
              <button type="button" className={`cursor-pointer rounded-lg border px-4 py-3 text-[11px] font-bold transition-all duration-150 focus-ring ${side === 'buy' ? 'border-[#157347] bg-[#e7f6ee] text-[#157347]' : 'border-[#dde5ed] bg-white text-[#5c6b7d] hover:bg-[#f6f9fc]'}`} onClick={() => setSide('buy')}><ArrowDownLeft size={13} className="mr-1.5 inline" /> Acheter</button>
              <button type="button" className={`cursor-pointer rounded-lg border px-4 py-3 text-[11px] font-bold transition-all duration-150 focus-ring ${side === 'sell' ? 'border-[#b42323] bg-[#fdecec] text-[#b42323]' : 'border-[#dde5ed] bg-white text-[#5c6b7d] hover:bg-[#f6f9fc]'}`} onClick={() => setSide('sell')}><ArrowUpRight size={13} className="mr-1.5 inline" /> Vendre</button>
            </div>
            <label className={label}>Quantité<input className={field} type="number" min={1} max={100000} value={qty || ''} onChange={e => setQty(Number(e.target.value))} /></label>
            <label className={`${label} mt-4`}>Type d’ordre<select className={field} value={orderType} onChange={e => setOrderType(e.target.value)}><option value="market">Au marché</option><option value="limit">À cours limité</option></select></label>
            {orderType === 'limit' && <label className={`${label} mt-4`}>Cours limite en FCFA<input className={field} type="number" min="0.01" max="100000000" step="0.01" value={limit || ''} onChange={e => setLimit(Number(e.target.value))} /></label>}
            <div className="mt-5 flex flex-col gap-2.5 rounded-xl border border-[#e6ebf1] bg-[#f8fafc] p-4 text-[11px] text-[#5c6b7d]">
              <div className="flex justify-between"><span>Montant brut</span><strong className={`${num} text-[#26374d]`}>{fmt(gross)} FCFA</strong></div>
              <div className="flex justify-between"><span>Frais estimés (1,30 %)</span><strong className={`${num} text-[#26374d]`}>{fmt(gross * 0.013)} FCFA</strong></div>
              <div className="flex justify-between border-t border-[#e6ebf1] pt-2.5 text-[12px] font-bold text-[#0a2f5c]"><span>Total estimé</span><span className={num}>{fmt(gross * 1.013)} FCFA</span></div>
            </div>
            <Button className="mt-5 w-full" disabled={busy || !qty || (orderType === 'limit' && limit <= 0)} onClick={() => {
              const id = requestId || crypto.randomUUID();
              setRequestId(id);
              run(async () => { await send({ action: 'order', requestId: id, code, side, orderType, quantity: qty, limit }); setRequestId(''); setMarketModal(false); }, 'Ordre enregistré.');
            }}>Confirmer {side === 'buy' ? 'l’achat' : 'la vente'}</Button>
            <small className="mt-3 block text-[9px] leading-[1.6] text-[#98a4b3]">Ordre transmis à la salle de marché après contrôle. Annulation possible tant qu’il est en attente.</small>
          </Modal>
          <section className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 pb-2 pt-6">
              <div>
                <span className={eyebrow}>Négociation</span>
                <h3 className="text-[16px] font-bold text-[#0a2f5c]">Historique des ordres</h3>
              </div>
              <span className="text-[9px] font-semibold uppercase tracking-[1px] text-[#8794a5]">{account.orders.length} ordre(s)</span>
            </div>
            {account.orders.length ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead><tr>{['Date', 'Titre', 'Sens', 'Type', 'Qté', 'Prix unit.', 'Montant brut', 'Frais', 'Statut', ''].map(h => <th key={h} className={th}>{h}</th>)}</tr></thead>
                  <tbody>
                    {account.orders.map(o => (
                      <tr key={o.id} className="cursor-pointer transition-colors duration-150 hover:bg-[#f6f9fc]" onClick={() => setOrderModal(o)}>
                        <td className={`${td} ${num}`}>{dtFR(o.created_at)}</td>
                        <td className={`${td} font-bold text-[#0a2f5c]`}>{o.code}</td>
                        <td className={td}><Pill tone={o.side === 'buy' ? 'green' : 'red'}>{o.side === 'buy' ? 'Achat' : 'Vente'}</Pill></td>
                        <td className={td}>{o.order_type === 'limit' ? 'Cours limité' : 'Au marché'}</td>
                        <td className={`${td} ${num}`}>{o.quantity}</td>
                        <td className={`${td} ${num}`}>{o.unit_price ? `${fmt(Number(o.unit_price))} FCFA` : '—'}</td>
                        <td className={`${td} font-bold text-[#0a2f5c] ${num}`}>{fmt(Number(o.gross))} FCFA</td>
                        <td className={`${td} ${num}`}>{fmt(Number(o.fee))} FCFA</td>
                        <td className={td}><StatusPill value={o.status} /></td>
                        <td className={`${td} text-right`}>
                          {o.status === 'pending'
                            ? <button className="cursor-pointer rounded-md border border-[#f5c9c9] px-2.5 py-1.5 text-[9px] font-bold uppercase tracking-[0.6px] text-[#b42323] transition-colors hover:bg-[#fdecec] focus-ring" disabled={busy} onClick={e => { e.stopPropagation(); run(() => send({ action: 'cancel', id: o.id }), 'Ordre annulé.'); }}>Annuler</button>
                            : <Eye size={14} className="ml-auto text-[#a6b2c1]" />}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState icon={TrendingUp}>Aucun ordre transmis pour le moment. Votre premier ordre apparaîtra dans cet historique.</EmptyState>}
          </section>
        </>}

        {section === 'operations' && <>
          <SectionHead eyebrowText="Caisse" title="Dépôt et retrait">
            Les demandes sont enregistrées puis traitées après vérification. Aucun transfert n’est exécuté automatiquement.
          </SectionHead>
          <div className="flex flex-col gap-5">
            <section className={panel}>
              <div className="px-6 pb-2 pt-6">
                <span className={eyebrow}>Nouvelle demande</span>
                <h3 className="text-[16px] font-bold text-[#0a2f5c]">Déposer ou retirer des fonds</h3>
                <p className={`mt-1.5 ${sub}`}>{!account.activated ? 'Compte non activé : déposez au moins 100 000 FCFA puis envoyez le numéro de série à votre agent sur WhatsApp.' : 'Les recharges de votre compte commencent à 10 000 FCFA.'}</p>
              </div>
              <form className="mx-auto flex w-full max-w-2xl flex-col items-center gap-4 p-6 pt-3" onSubmit={e => {
                e.preventDefault();
                const amt = Number(amount);
                run(async () => {
                  const result = await send({ action: 'operation', kind, amount: amt, channel, provider }) as { serialCode?: string };
                  if (kind === 'deposit' && result?.serialCode) setLastDeposit({ serial: result.serialCode, amount: amt, channel, providerName: providerLabel(account.providers, provider) });
                  setAmount('');
                }, kind === 'deposit' ? 'Demande enregistrée : envoyez le numéro de série à votre agent sur WhatsApp.' : 'Demande enregistrée.');
              }}>
                <div className="grid w-full grid-cols-2 gap-2">
                  <button type="button" className={`cursor-pointer rounded-lg border px-4 py-3 text-center text-[11px] font-bold transition-all duration-150 focus-ring ${kind === 'deposit' ? 'border-[#157347] bg-[#e7f6ee] text-[#157347]' : 'border-[#dde5ed] bg-white text-[#5c6b7d] hover:bg-[#f6f9fc]'}`} onClick={() => { setKind('deposit'); setLastDeposit(null); }}><ArrowDownLeft size={13} className="mr-1.5 inline" /> Dépôt</button>
                  <button type="button" className={`cursor-pointer rounded-lg border px-4 py-3 text-center text-[11px] font-bold transition-all duration-150 focus-ring ${kind === 'withdrawal' ? 'border-[#b42323] bg-[#fdecec] text-[#b42323]' : 'border-[#dde5ed] bg-white text-[#5c6b7d] hover:bg-[#f6f9fc]'}`} onClick={() => { setKind('withdrawal'); setLastDeposit(null); }}><ArrowUpRight size={13} className="mr-1.5 inline" /> Retrait</button>
                </div>
                <div className="grid w-full grid-cols-2 gap-3">
                  {[
                    { id: 'mobile_money', icon: Smartphone, text: 'Mobile Money' },
                    { id: 'bank', icon: Landmark, text: 'Virement bancaire' },
                  ].map(c => (
                    <button type="button" key={c.id} className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl border p-4 text-center transition-all duration-150 focus-ring ${channel === c.id ? 'border-[#c9a227] bg-[#fdf9ec] shadow-[0_0_0_1px_#c9a227]' : 'border-[#dde5ed] bg-white hover:bg-[#f6f9fc]'}`} onClick={() => { setChannel(c.id); setProvider(''); }} aria-pressed={channel === c.id}>
                      <c.icon size={18} className={channel === c.id ? 'text-[#a4862a]' : 'text-[#8794a5]'} />
                      <span className={`text-[11px] font-bold ${channel === c.id ? 'text-[#0a2f5c]' : 'text-[#5c6b7d]'}`}>{c.text}</span>
                    </button>
                  ))}
                </div>
                <div className="grid w-full grid-cols-2 gap-3 min-[560px]:grid-cols-3" role="group" aria-label={channel === 'mobile_money' ? 'Choix de l\'opérateur Mobile Money' : 'Choix de la banque'}>
                  {account.providers.filter(p => p.kind === channel).map(p => (
                    <button type="button" key={p.slug} className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border p-3 text-center transition-all duration-150 focus-ring ${provider === p.slug ? 'border-[#c9a227] bg-[#fdf9ec] shadow-[0_0_0_1px_#c9a227]' : 'border-[#dde5ed] bg-white hover:bg-[#f6f9fc]'}`} onClick={() => setProvider(p.slug)} aria-pressed={provider === p.slug}>
                      {p.logo_url
                        ? <img src={p.logo_url} alt="" className="h-8 w-auto max-w-full object-contain" loading="lazy" />
                        : <span className="flex h-8 min-w-8 items-center justify-center rounded-md bg-[#f1f4f8] px-1.5 text-[11px] font-bold text-[#0a2f5c]">{providerInitials(p.name)}</span>}
                      <span className={`text-[10px] font-bold leading-tight ${provider === p.slug ? 'text-[#0a2f5c]' : 'text-[#5c6b7d]'}`}>{p.name}</span>
                      {p.countries && <span className="line-clamp-2 text-[8px] leading-tight text-[#98a4b3]">{p.countries}</span>}
                    </button>
                  ))}
                </div>
                {!provider && <p className="text-[10px] text-[#77818f]">Sélectionnez {channel === 'mobile_money' ? 'un opérateur Mobile Money' : 'une banque'} pour continuer.</p>}
                <label className={`w-full ${label}`}>Montant en FCFA
                  <input className={field} type="number" value={amount} onChange={e => setAmount(e.target.value)} min={kind === 'deposit' ? minDeposit : 1} required placeholder={kind === 'deposit' ? `Min. ${fmt(minDeposit)}` : 'Montant souhaité'} />
                </label>
                {kind === 'deposit' && (
                  <div className="flex w-full flex-wrap justify-center gap-2">
                    {[100000, 250000, 500000, 1000000].map(v => (
                      <button type="button" key={v} className={`cursor-pointer rounded-full border px-3 py-1.5 text-[10px] font-bold transition-colors focus-ring ${Number(amount) === v ? 'border-[#c9a227] bg-[#fdf9ec] text-[#8a6d1a]' : 'border-[#dde5ed] bg-white text-[#5c6b7d] hover:bg-[#f6f9fc]'}`} onClick={() => setAmount(String(v))}>{fmt(v)}</button>
                    ))}
                  </div>
                )}
                <Button type="submit" disabled={busy || !amount || !provider}>Enregistrer la demande</Button>
              </form>
              {lastDeposit && (
                <div className="mx-6 mb-6 rounded-xl border border-[#ecdfa8] bg-[#fdf9ec] p-5">
                  <small className="text-[9px] font-bold uppercase tracking-[1.2px] text-[#8a6d1a]">Numéro de série</small>
                  <code className="mt-1 block text-[15px] font-bold tracking-[1px] text-[#0a2f5c]">{lastDeposit.serial}</code>
                  <button className="mt-2 flex cursor-pointer items-center gap-1.5 text-[10px] font-bold text-[#8a6d1a] hover:underline focus-ring" onClick={() => copySerial(lastDeposit.serial)}>{copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copié' : 'Copier'}</button>
                  <p className="mt-2 text-[10px] leading-[1.7] text-[#6d5a1c]">{fmt(lastDeposit.amount)} FCFA · {lastDeposit.providerName || channelLabel(lastDeposit.channel)} · En attente de confirmation de l’agent : envoyez ce numéro à votre agent par WhatsApp.</p>
                  <a className="mt-3 inline-flex items-center gap-2 text-[10px] font-bold text-[#0a2f5c] hover:underline focus-ring" href={waLink(lastDeposit.serial, lastDeposit.amount, lastDeposit.channel, account.profile.full_name, lastDeposit.providerName)} target="_blank" rel="noreferrer"><MessageCircle size={13} /> Envoyer à mon agent sur WhatsApp</a>
                </div>
              )}
            </section>
            <section className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-3 px-6 pb-2 pt-6">
                <div>
                  <span className={eyebrow}>Mouvements</span>
                  <h3 className="text-[16px] font-bold text-[#0a2f5c]">Historique des dépôts / retraits</h3>
                </div>
                <span className="text-[9px] font-semibold uppercase tracking-[1px] text-[#8794a5]">{account.operations.length} demande(s)</span>
              </div>
              {account.operations.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead><tr>{['Date', 'Opération', 'Canal', 'Référence', 'Montant', 'Statut'].map(h => <th key={h} className={th}>{h}</th>)}</tr></thead>
                    <tbody>
                      {account.operations.map(o => (
                        <tr key={o.id} className="cursor-pointer transition-colors duration-150 hover:bg-[#f6f9fc]" onClick={() => setOpModal(o)}>
                          <td className={`${td} ${num}`}>{dtFR(o.created_at)}</td>
                          <td className={`${td} font-bold text-[#0a2f5c]`}>{opLabel(o)}</td>
                          <td className={td}>{o.kind === 'certificate' ? '—' : `${channelLabel(o.channel ?? '')}${o.provider ? ` · ${providerLabel(account.providers, o.provider)}` : ''}`}</td>
                          <td className={`${td} ${num}`}>{o.serial_code ?? '—'}</td>
                          <td className={`${td} font-bold text-[#0a2f5c] ${num}`}>{o.amount ? `${fmt(Number(o.amount))} FCFA` : '—'}</td>
                          <td className={td}><Pill tone={o.kind === 'deposit' && o.status === 'pending' ? 'amber' : statusTone[o.status] ?? 'gray'}>{opStatus(o)}</Pill></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <EmptyState icon={Wallet}>Aucun dépôt ni retrait enregistré. Vos demandes apparaîtront dans cet historique.</EmptyState>}
            </section>
          </div>
        </>}

        {section === 'documents' && <>
          <SectionHead eyebrowText="Conformité" title="Mes documents">
            Dossier : {status[kycStatus]} · Utilisez uniquement des pièces fictives pour les essais.
          </SectionHead>
          <div className="flex flex-col gap-5">
            <section className={panel}>
              <div className="px-6 pb-2 pt-6">
                <span className={eyebrow}>Nouveau dépôt</span>
                <h3 className="text-[16px] font-bold text-[#0a2f5c]">Déposer une pièce</h3>
              </div>
              <form className="flex max-w-2xl flex-col gap-4 p-6 pt-3" onSubmit={form(v => run(async () => {
                const r = await fetch('/api/investisseur/documents', { method: 'POST', body: v });
                if (!r.ok) throw Error((await r.json().catch(() => ({}))).error || 'Dépôt indisponible.');
              }, 'Pièce enregistrée.'))}>
                <label className={label}>Type de pièce<select className={field} name="kind">{Object.entries(kinds).map(([key, kindLabel]) => <option key={key} value={key}>{kindLabel}</option>)}</select></label>
                <label className={label}>Fichier (PDF, PNG ou JPEG, 4 Mio max.)<input className={field} name="file" type="file" required accept="application/pdf,image/jpeg,image/png" /></label>
                <Button type="submit" disabled={busy}>Déposer la pièce</Button>
                <button type="button" className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#c9a227] bg-[#fdf9ec] px-4 py-3 text-[11px] font-bold text-[#8a6d1a] transition-colors hover:bg-[#f8f0d4] focus-ring disabled:cursor-not-allowed disabled:opacity-40" disabled={busy} onClick={() => run(() => send({ action: 'kyc' }), 'Dossier transmis pour contrôle.')}>
                  <ShieldCheck size={15} /> Soumettre le dossier au contrôle
                </button>
              </form>
            </section>
            <section className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-3 px-6 pb-2 pt-6">
                <div>
                  <span className={eyebrow}>Pièces</span>
                  <h3 className="text-[16px] font-bold text-[#0a2f5c]">Documents transmis</h3>
                </div>
                <span className="text-[9px] font-semibold uppercase tracking-[1px] text-[#8794a5]">{account.documents.length} pièce(s)</span>
              </div>
              {account.documents.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead><tr>{['Date', 'Type', 'Format', 'Taille', 'Statut', ''].map(h => <th key={h} className={th}>{h}</th>)}</tr></thead>
                    <tbody>
                      {account.documents.map(d => (
                        <tr key={d.id} className="cursor-pointer transition-colors duration-150 hover:bg-[#f6f9fc]" onClick={() => setDocModal(d)}>
                          <td className={`${td} ${num}`}>{dtFR(d.created_at)}</td>
                          <td className={`${td} font-bold text-[#0a2f5c]`}>{kinds[d.kind] ?? d.kind}</td>
                          <td className={td}>{d.mime_type === 'application/pdf' ? 'PDF' : d.mime_type?.split('/')[1]?.toUpperCase() ?? '—'}</td>
                          <td className={`${td} ${num}`}>{d.byte_size ? `${(Number(d.byte_size) / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} Kio` : '—'}</td>
                          <td className={td}><StatusPill value={d.status} /></td>
                          <td className={`${td} text-right`}><Eye size={14} className="ml-auto text-[#a6b2c1]" /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <EmptyState icon={FolderOpen}>Aucune pièce déposée. Vos documents de conformité apparaîtront ici.</EmptyState>}
            </section>
          </div>
        </>}

        {section === 'releves' && <>
          <SectionHead eyebrowText="Reporting" title="Relevés et attestations">
            Téléchargez l’historique de votre compte et demandez vos attestations officielles.
          </SectionHead>
          <div className="grid gap-4 sm:grid-cols-3">
            <a className={`${panel} group flex items-center gap-4 p-6 no-underline transition-all duration-200 hover:-translate-y-0.5 hover:border-[#c9a22766] focus-ring`} href="/api/investisseur/releve?format=csv">
              <span className="flex size-12 items-center justify-center rounded-full bg-[#eef2f7] text-[#0a2f5c] transition-colors group-hover:bg-[#c9a227] group-hover:text-[#102f52]"><Download size={21} /></span>
              <span>
                <strong className="block text-[13px] font-bold text-[#0a2f5c]">Relevé de compte (CSV)</strong>
                <small className="mt-1 block text-[10px] leading-[1.6] text-[#77818f]">Export de vos opérations, ordres et positions, compatible tableur.</small>
              </span>
              <ArrowUpRight size={16} className="ml-auto text-[#a4862a] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </a>
            <a className={`${panel} group flex items-center gap-4 p-6 no-underline transition-all duration-200 hover:-translate-y-0.5 hover:border-[#c9a22766] focus-ring`} href="/api/investisseur/releve?format=xlsx">
              <span className="flex size-12 items-center justify-center rounded-full bg-[#eef2f7] text-[#0a2f5c] transition-colors group-hover:bg-[#c9a227] group-hover:text-[#102f52]"><FileSpreadsheet size={21} /></span>
              <span>
                <strong className="block text-[13px] font-bold text-[#0a2f5c]">Relevé de compte (Excel)</strong>
                <small className="mt-1 block text-[10px] leading-[1.6] text-[#77818f]">Classeur XLSX : synthèse, opérations, ordres et positions.</small>
              </span>
              <ArrowUpRight size={16} className="ml-auto text-[#a4862a] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </a>
            <a className={`${panel} group flex items-center gap-4 p-6 no-underline transition-all duration-200 hover:-translate-y-0.5 hover:border-[#c9a22766] focus-ring`} href="/api/investisseur/releve?format=pdf">
              <span className="flex size-12 items-center justify-center rounded-full bg-[#eef2f7] text-[#0a2f5c] transition-colors group-hover:bg-[#c9a227] group-hover:text-[#102f52]"><FileText size={21} /></span>
              <span>
                <strong className="block text-[13px] font-bold text-[#0a2f5c]">Relevé de compte (PDF)</strong>
                <small className="mt-1 block text-[10px] leading-[1.6] text-[#77818f]">Document officiel paginé, prêt à imprimer ou à archiver.</small>
              </span>
              <ArrowUpRight size={16} className="ml-auto text-[#a4862a] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </a>
            <button className={`${panel} group flex cursor-pointer items-center gap-4 p-6 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#c9a22766] focus-ring disabled:cursor-not-allowed disabled:opacity-40`} disabled={busy} onClick={() => run(() => send({ action: 'operation', kind: 'certificate' }), 'Demande d’attestation enregistrée.')}>
              <span className="flex size-12 items-center justify-center rounded-full bg-[#eef2f7] text-[#0a2f5c] transition-colors group-hover:bg-[#c9a227] group-hover:text-[#102f52]"><FileText size={21} /></span>
              <span>
                <strong className="block text-[13px] font-bold text-[#0a2f5c]">Demander une attestation</strong>
                <small className="mt-1 block text-[10px] leading-[1.6] text-[#77818f]">Attestation de détention ou d’opérations, délivrée après vérification.</small>
              </span>
              <ArrowUpRight size={16} className="ml-auto text-[#a4862a] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </button>
          </div>
          <section className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 pb-2 pt-6">
              <div>
                <span className={eyebrow}>Demandes</span>
                <h3 className="text-[16px] font-bold text-[#0a2f5c]">Attestations demandées</h3>
              </div>
              <span className="text-[9px] font-semibold uppercase tracking-[1px] text-[#8794a5]">{account.operations.filter(o => o.kind === 'certificate').length} demande(s)</span>
            </div>
            {account.operations.some(o => o.kind === 'certificate') ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead><tr>{['Date de demande', 'Type', 'Statut'].map(h => <th key={h} className={th}>{h}</th>)}</tr></thead>
                  <tbody>
                    {account.operations.filter(o => o.kind === 'certificate').map(o => (
                      <tr key={o.id} className="cursor-pointer transition-colors duration-150 hover:bg-[#f6f9fc]" onClick={() => setOpModal(o)}>
                        <td className={`${td} ${num}`}>{dtFR(o.created_at)}</td>
                        <td className={`${td} font-bold text-[#0a2f5c]`}>Attestation</td>
                        <td className={td}><StatusPill value={o.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState icon={FileText}>Aucune attestation demandée. Utilisez le bouton ci-dessus pour en demander une.</EmptyState>}
          </section>
        </>}

        {section === 'assistance' && <>
          <SectionHead eyebrowText="Support" title="Assistance">
            Une équipe à votre écoute, une réponse sous 24 heures ouvrées.
          </SectionHead>
          <div className="flex flex-col gap-5">
            <section className={panel}>
              <div className="px-6 pb-2 pt-6">
                <span className={eyebrow}>Votre demande</span>
                <h3 className="text-[16px] font-bold text-[#0a2f5c]">Écrire à l’assistance</h3>
              </div>
              <form className="flex max-w-2xl flex-col gap-4 p-6 pt-3" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; const v = new FormData(f); run(async () => { await send({ action: 'support', message: v.get('message') }); f.reset(); }, 'Demande enregistrée dans votre espace.'); }}>
                <label className={label}>Votre question<textarea className={`${field} min-h-[140px] resize-y`} name="message" minLength={10} maxLength={3000} required placeholder="Décrivez votre demande le plus précisément possible…" /></label>
                <Button type="submit" disabled={busy}>Enregistrer la demande</Button>
              </form>
            </section>
            <section className={`${panel} flex flex-col gap-4 p-6`}>
              <span className={eyebrow}>Canaux officiels</span>
              <div className="flex items-start gap-3.5 rounded-xl border border-[#e6ebf1] bg-[#f8fafc] p-4">
                <MessageCircle size={19} className="mt-0.5 shrink-0 text-[#c9a227]" />
                <div>
                  <strong className="block text-[12px] font-bold text-[#0a2f5c]">Assistance WhatsApp</strong>
                  <p className="mt-1 text-[10px] leading-[1.7] text-[#77818f]">Le canal officiel vous accompagne pour votre compte, vos documents et vos opérations. N’utilisez jamais un contact non vérifié.</p>
                </div>
              </div>
              <div className="flex items-start gap-3.5 rounded-xl border border-[#e6ebf1] bg-[#f8fafc] p-4">
                <ShieldCheck size={19} className="mt-0.5 shrink-0 text-[#c9a227]" />
                <div>
                  <strong className="block text-[12px] font-bold text-[#0a2f5c]">Sécurité</strong>
                  <p className="mt-1 text-[10px] leading-[1.7] text-[#77818f]">Vos demandes sont enregistrées dans votre espace et traitées par nos équipes sous 24 heures ouvrées.</p>
                </div>
              </div>
            </section>
          </div>
        </>}

        {section === 'profil' && <>
          <SectionHead eyebrowText="Compte" title="Profil et sécurité">
            {account.email} · Adresse vérifiée
          </SectionHead>
          <div className="flex flex-col gap-5">
            <section className={panel}>
              <div className="px-6 pb-2 pt-6">
                <span className={eyebrow}>Informations</span>
                <h3 className="text-[16px] font-bold text-[#0a2f5c]">Mon profil</h3>
              </div>
              <form className="flex max-w-2xl flex-col gap-4 p-6 pt-3" onSubmit={form(v => run(() => send({ action: 'profile', firstName: v.get('firstName'), lastName: v.get('lastName'), phone: v.get('phone'), country: v.get('country') }), 'Profil mis à jour.'))}>
                <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
                  <label className={label}>Prénoms<input className={field} name="firstName" defaultValue={account.profile.first_name} required minLength={1} maxLength={80} /></label>
                  <label className={label}>Nom<input className={field} name="lastName" defaultValue={account.profile.last_name} required minLength={1} maxLength={80} /></label>
                  <label className={label}>Téléphone au format international<input className={field} name="phone" type="tel" defaultValue={account.profile.phone ?? ''} maxLength={16} placeholder="+225…" /></label>
                  <label className={label}>Pays de résidence<select className={field} name="country" defaultValue={account.profile.country_code ?? ''} required><option value="" disabled>Choisir</option>{Object.entries(countries).map(([key, countryLabel]) => <option key={key} value={key}>{countryLabel}</option>)}</select></label>
                </div>
                <div><Button type="submit" disabled={busy}>Enregistrer le profil</Button></div>
              </form>
            </section>
            <section className={panel}>
              <div className="px-6 pb-2 pt-6">
                <span className={eyebrow}>Sécurité</span>
                <h3 className="text-[16px] font-bold text-[#0a2f5c]">Modifier le mot de passe</h3>
              </div>
              <form className="flex max-w-2xl flex-col gap-4 p-6 pt-3" onSubmit={e => {
                e.preventDefault();
                const f = e.currentTarget, v = new FormData(f);
                run(async () => {
                  if (!isStrongPassword(String(v.get('next') ?? ''))) throw Error('Le nouveau mot de passe doit contenir au moins 8 caractères, une majuscule, une minuscule, un chiffre et un caractère spécial.');
                  if (!(await authRequest('change-password', { currentPassword: v.get('current'), newPassword: v.get('next'), revokeOtherSessions: true })).ok) throw Error('Vérifiez le mot de passe actuel et le nouveau mot de passe.');
                  f.reset();
                }, 'Mot de passe modifié. Les autres sessions ont été fermées.', false);
              }}>
                <label className={label}>Mot de passe actuel<input className={field} type="password" name="current" required autoComplete="current-password" maxLength={128} /></label>
                <label className={label}>Nouveau mot de passe<input className={field} type="password" name="next" required autoComplete="new-password" minLength={8} maxLength={128} /></label>
                <div className="flex items-center gap-4">
                  <Button type="submit" disabled={busy}>Modifier</Button>
                  <a href="/connexion" className="text-[10px] font-bold text-[#0a2f5c] hover:underline focus-ring">Mot de passe oublié</a>
                </div>
              </form>
            </section>
          </div>
          <section className={panel}>
            <div className="px-6 pb-2 pt-6">
              <span className={eyebrow}>Conformité</span>
              <h3 className="text-[16px] font-bold text-[#0a2f5c]">Pièce d’identité associée au compte</h3>
              <p className={`mt-1.5 ${sub}`}>Cliquez sur une pièce pour l’afficher en grand.</p>
            </div>
            <div className="p-6 pt-3">
              {account.documents.some(d => ['passport', 'identity-card', 'residence-card'].includes(d.kind)) ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  {account.documents.filter(d => ['passport', 'identity-card', 'residence-card'].includes(d.kind)).map(d => (
                    <button key={d.id} className="group cursor-pointer text-left focus-ring" onClick={() => setDocModal(d)}>
                      {d.mime_type === 'application/pdf'
                        ? <span className="flex h-[150px] w-full items-center justify-center rounded-lg border border-[#e6ebf1] bg-[#f4f7fa] transition-colors group-hover:border-[#c9a22766]"><FileText size={30} className="text-[#8794a5]" /></span>
                        : <img src={`/api/investisseur/documents/${d.id}`} alt={`Pièce ${kinds[d.kind] ?? d.kind}`} className="h-[150px] w-full rounded-lg border border-[#e6ebf1] bg-[#f4f7fa] object-cover transition-all duration-200 group-hover:border-[#c9a22766]" />}
                      <small className="mt-2 flex items-center justify-between text-[10px] font-semibold text-[#77818f]">
                        {kinds[d.kind] ?? d.kind} · {status[d.status] ?? d.status}
                        <Eye size={13} className="text-[#a6b2c1]" />
                      </small>
                    </button>
                  ))}
                </div>
              ) : <EmptyState icon={FolderOpen}>Aucune pièce d’identité déposée pour le moment.</EmptyState>}
            </div>
          </section>
        </>}
      </div>

      <Modal open={!!opModal} onClose={() => setOpModal(null)} eyebrowText="Opération" title={opModal ? opLabel(opModal) : ''}>
        {opModal && <div>
          <dl>
            <DetailRow k="Date de demande">{dtFR(opModal.created_at)}</DetailRow>
            {opModal.kind !== 'certificate' && <DetailRow k="Canal">{channelLabel(opModal.channel ?? '')}{opModal.provider ? ` · ${providerLabel(account.providers, opModal.provider)}` : ''}</DetailRow>}
            {opModal.is_activation && <DetailRow k="Nature">Dépôt d’activation du compte</DetailRow>}
            {opModal.serial_code && <DetailRow k="Numéro de série">{opModal.serial_code}</DetailRow>}
            <DetailRow k="Montant">{opModal.amount ? `${fmt(Number(opModal.amount))} FCFA` : '—'}</DetailRow>
            <DetailRow k="Statut">{opStatus(opModal)}</DetailRow>
            {opModal.credited_at && <DetailRow k="Crédité le">{dtFR(opModal.credited_at)}</DetailRow>}
          </dl>
          <Timeline steps={[
            { label: 'Demande enregistrée', date: opModal.created_at, state: 'done' },
            { label: opModal.kind === 'deposit' ? 'Confirmation de l’agent' : 'Traitement par nos équipes', date: opModal.status === 'processing' ? opModal.created_at : null, state: ['pending', 'processing', 'quarantined'].includes(opModal.status) ? 'current' : 'done' },
            { label: opModal.kind === 'deposit' ? 'Solde crédité' : opModal.kind === 'withdrawal' ? 'Fonds transférés' : 'Attestation délivrée', date: opModal.credited_at, state: ['completed', 'executed', 'approved'].includes(opModal.status) ? 'done' : 'todo' },
          ]} />
          {opModal.kind === 'deposit' && opModal.status === 'pending' && opModal.serial_code && (
            <div className="mt-5 rounded-xl border border-[#ecdfa8] bg-[#fdf9ec] p-4">
              <p className="text-[10px] leading-[1.7] text-[#6d5a1c]">Transmettez le numéro de série <strong>{opModal.serial_code}</strong> à votre agent sur WhatsApp pour confirmer ce dépôt.</p>
              <a className="mt-2.5 inline-flex items-center gap-2 text-[10px] font-bold text-[#0a2f5c] hover:underline focus-ring" href={waLink(opModal.serial_code, Number(opModal.amount), opModal.channel ?? 'mobile_money', account.profile.full_name, providerLabel(account.providers, opModal.provider))} target="_blank" rel="noreferrer"><MessageCircle size={13} /> Envoyer à mon agent</a>
            </div>
          )}
        </div>}
      </Modal>

      <Modal open={!!orderModal} onClose={() => setOrderModal(null)} eyebrowText="Ordre" title={orderModal ? `${orderModal.side === 'buy' ? 'Achat' : 'Vente'} · ${orderModal.code}` : ''}>
        {orderModal && <div>
          <dl>
            <DetailRow k="Date de transmission">{dtFR(orderModal.created_at)}</DetailRow>
            <DetailRow k="Sens">{orderModal.side === 'buy' ? 'Achat' : 'Vente'}</DetailRow>
            <DetailRow k="Type">{orderModal.order_type === 'limit' ? 'À cours limité' : 'Au marché'}</DetailRow>
            <DetailRow k="Quantité">{orderModal.quantity} titre(s)</DetailRow>
            <DetailRow k="Prix unitaire">{orderModal.unit_price ? `${fmt(Number(orderModal.unit_price))} FCFA` : 'Au marché'}</DetailRow>
            <DetailRow k="Montant brut">{fmt(Number(orderModal.gross))} FCFA</DetailRow>
            <DetailRow k="Frais">{fmt(Number(orderModal.fee))} FCFA</DetailRow>
            <DetailRow k="Statut">{status[orderModal.status] ?? orderModal.status}</DetailRow>
          </dl>
          {orderModal.status === 'pending' && (
            <Button className="mt-5" disabled={busy} onClick={() => { const id = orderModal.id; setOrderModal(null); run(() => send({ action: 'cancel', id }), 'Ordre annulé.'); }}>Annuler cet ordre</Button>
          )}
        </div>}
      </Modal>

      <Modal open={!!docModal} onClose={() => setDocModal(null)} eyebrowText="Document" title={docModal ? kinds[docModal.kind] ?? docModal.kind : ''}>
        {docModal && <div>
          {docModal.mime_type === 'application/pdf'
            ? <object className="h-[380px] w-full rounded-lg border border-[#e6ebf1] bg-[#f4f7fa]" data={`/api/investisseur/documents/${docModal.id}`} type="application/pdf" aria-label={`Pièce ${kinds[docModal.kind] ?? docModal.kind}`}><p className={sub}>Aperçu PDF indisponible dans ce navigateur.</p></object>
            : <img src={`/api/investisseur/documents/${docModal.id}`} alt={`Pièce ${kinds[docModal.kind] ?? docModal.kind}`} className="max-h-[420px] w-full rounded-lg border border-[#e6ebf1] bg-[#f4f7fa] object-contain" />}
          <dl className="mt-4">
            <DetailRow k="Type">{kinds[docModal.kind] ?? docModal.kind}</DetailRow>
            <DetailRow k="Déposé le">{dtFR(docModal.created_at)}</DetailRow>
            <DetailRow k="Format">{docModal.mime_type}</DetailRow>
            <DetailRow k="Taille">{docModal.byte_size ? `${(Number(docModal.byte_size) / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} Kio` : '—'}</DetailRow>
            <DetailRow k="Statut"><StatusPill value={docModal.status} /></DetailRow>
          </dl>
        </div>}
      </Modal>
      {logoutDialog}
    </div>
  );
}
