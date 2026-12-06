'use client';

import { useEffect, useState, type ComponentType, type FormEvent } from 'react';
import { FileText, FolderOpen, LayoutDashboard, LifeBuoy, LogOut, Menu, TrendingUp, UserRound, Wallet, X } from 'lucide-react';
import { stocks, bonds, fmt } from '../data';
import { Button } from '../../components/ui/button';
import { authRequest } from '../account-client';
import { countries, isStrongPassword } from '../../lib/onboarding';

type Row = Record<string, string>;
type Account = {
  email: string; name?: string; profile: Row | null; wallet: Row; positions: Row[]; orders: Row[];
  documents: Row[]; operations: Row[]; activated: boolean;
};
type SectionId = 'dashboard' | 'ordres' | 'operations' | 'documents' | 'releves' | 'assistance' | 'profil';
const titles = [...stocks, ...bonds];
const kinds = { 'identity-card': 'CNI', passport: 'Passeport', 'residence-card': 'Carte de séjour', selfie: 'Selfie de contrôle', 'address-proof': 'Justificatif de domicile', 'bank-statement': 'Relevé bancaire', 'payment-proof': 'Justificatif de paiement' };
const status = { pending: 'En attente', processing: 'En traitement', completed: 'Crédité', executed: 'Exécuté', cancelled: 'Annulé', draft: 'Brouillon', submitted: 'Soumis', approved: 'Validé', rejected: 'Refusé', quarantined: 'En contrôle', accepted: 'Accepté' };
const opLabel = (o: Row) => o.kind === 'deposit' ? (o.is_activation ? 'Dépôt d’activation' : 'Dépôt') : o.kind === 'withdrawal' ? 'Retrait' : 'Attestation';
const opStatus = (o: Row) => o.kind === 'deposit' && o.status === 'pending' ? 'En attente de confirmation de l’agent' : status[o.status] ?? o.status;
const channelLabel = (channel: string) => channel === 'mobile_money' ? 'Mobile Money' : 'Virement bancaire';
const waLink = (serial: string, amount: number, channel: string, name: string) =>
  `https://wa.me/?text=${encodeURIComponent(`Bonjour, je souhaite créditer mon compte BVRM.\nNuméro de série : ${serial}\nMontant : ${fmt(amount)} FCFA\nMoyen de paiement : ${channelLabel(channel)}\nTitulaire : ${name}`)}`;
const sections: { id: SectionId; label: string; icon: ComponentType<{ size?: number | string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'ordres', label: 'Ordres et portefeuille', icon: TrendingUp },
  { id: 'operations', label: 'Dépôt et retrait', icon: Wallet },
  { id: 'documents', label: 'Documents', icon: FolderOpen },
  { id: 'releves', label: 'Relevés et attestations', icon: FileText },
  { id: 'assistance', label: 'Assistance', icon: LifeBuoy },
  { id: 'profil', label: 'Profil et sécurité', icon: UserRound },
];
const kycBadgeStyles: Record<string, string> = { approved: 'bg-[#2dd17b] text-[#0a2f5c]', submitted: 'bg-[#c9a227] text-[#102f52]', rejected: 'bg-[#dc2626] text-white' };
const badgeClass = 'inline-flex items-center gap-1.5 self-start rounded-full px-[11px] py-[5px] text-[10px] font-bold text-[#c8d6e5]';
const panelClass = 'rounded-xl border border-[#e5eaf0] bg-white p-[25px] shadow-[0_4px_25px_#0a2f5c03] print:shadow-none';
const eyebrowClass = 'mb-3 block text-[8px] font-[750] tracking-[1.6px] text-[#a4862a] max-[760px]:mb-[11px] max-[760px]:text-[7px] max-[760px]:tracking-[1.3px]';
const mutedClass = 'my-4 text-[11px] leading-[1.8] text-[#8b98a7]';
const linkClass = 'mt-[23px] flex cursor-pointer items-center gap-[9px] text-[10px] font-bold text-[#0a2f5c] disabled:cursor-not-allowed disabled:opacity-40';
const holdingClass = 'flex items-center justify-between border-b border-[#edf1f5] py-5 text-xs leading-[1.6] max-[760px]:flex-wrap max-[760px]:gap-2 max-[760px]:text-[10px]';
const statCardClass = 'flex flex-col gap-[7px] rounded-xl border border-[#e5eaf0] bg-white p-[18px]';
const statLabelClass = 'text-[10px] font-bold uppercase tracking-[1.1px] text-[#77818f]';
const statValueClass = 'text-[21px] leading-[1.2] text-[#0a2f5c] tabular-nums';
const labelClass = 'my-[15px] block text-[11px] text-[#52677f]';
const fieldClass = 'mt-[7px] block w-full rounded-md border border-[#e0e7ee] bg-white px-[13px] py-3 text-xs text-[#374151] focus-ring';
const headingClass = 'text-[32px] font-bold leading-[1.2] tracking-[-0.035em] text-[#0a2f5c]';
const subheadingClass = 'text-[19px] font-bold leading-[1.2] tracking-[-0.035em] text-[#0a2f5c]';
const paraClass = 'text-[#77818f]';

export default function Dashboard({ instrument }: { instrument?: string }) {
  const [account, setAccount] = useState<Account>();
  const [section, setSection] = useState<SectionId>(titles.some(t => t.code === instrument) ? 'ordres' : 'dashboard');
  const [menuOpen, setMenuOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [side, setSide] = useState('buy');
  const [orderType, setOrderType] = useState('market');
  const [code, setCode] = useState(titles.some(t => t.code === instrument) ? instrument : titles[0].code);
  const [qty, setQty] = useState(1);
  const [limit, setLimit] = useState(0);
  const [requestId, setRequestId] = useState('');
  const [kind, setKind] = useState('deposit');
  const [idKind, setIdKind] = useState('identity-card');
  const [lastDeposit, setLastDeposit] = useState<{ serial: string; amount: number; channel: string } | null>(null);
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
    if (!(await authRequest('sign-out', {})).ok) throw Error('Déconnexion indisponible.');
    window.location.replace('/connexion');
  }
  const form = (callback: (data: FormData) => void) => (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); callback(new FormData(event.currentTarget));
  };
  const kycStatus = account?.profile?.kyc_status ?? 'draft';
  if (!account) return <p role="status" className="px-[28px] pb-[80px] pt-[30px]">{message || 'Chargement de votre espace…'}</p>;
  if (!account.profile?.registration_complete) return <div className="flex flex-col gap-4 px-[28px] pb-[80px] pt-[30px]">
    <p role="status" aria-live="polite" className={paraClass}>{message}</p>
    <section className={panelClass} id="finalisation">
      <h2 className={headingClass}>Finalisez l’ouverture de votre compte</h2>
      <p className={paraClass}>Dernière étape : déposez une pièce d’identité. Une fois enregistrée, elle rejoint votre dossier et votre espace s’ouvre.</p>
      <form onSubmit={form(v => run(async () => {
        v.set('action', 'onboarding');
        const r = await fetch('/api/investisseur/documents', { method: 'POST', body: v });
        const result = await r.json().catch(() => null);
        if (!r.ok || result?.onboardingComplete !== true) throw Error(result?.error || 'Le dépôt n’a pas pu être confirmé. Réessayez.');
      }, 'Pièce déposée : ouverture finalisée. Ouverture de votre espace…'))}>
        <label className={labelClass}>Prénoms<input className={fieldClass} name="firstName" required minLength={1} maxLength={80} placeholder="Vos prénoms" defaultValue={account.profile?.first_name ?? account.name?.split(/\s+/)[0] ?? ''} /></label>
        <label className={labelClass}>Nom<input className={fieldClass} name="lastName" required minLength={1} maxLength={80} placeholder="Votre nom de famille" defaultValue={account.profile?.last_name ?? account.name?.split(/\s+/).slice(1).join(' ')} /></label>
        <label className={labelClass}>Pays de résidence<select className={fieldClass} name="country" defaultValue={account.profile?.country_code ?? 'CI'} required>{Object.entries(countries).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label className={labelClass}>Téléphone au format international<input className={fieldClass} name="phone" type="tel" required pattern="\+[1-9][0-9]{7,14}" maxLength={16} placeholder="+225…" defaultValue={account.profile?.phone ?? '+225'} /></label>
        <label className={labelClass}>Type de pièce d’identité<select className={fieldClass} name="kind" value={idKind} onChange={e => setIdKind(e.target.value)} required>{['identity-card','passport','residence-card'].map(key => <option key={key} value={key}>{kinds[key]}</option>)}</select></label>
        <label className={labelClass}>Photo du recto<input className={fieldClass} name="frontFile" type="file" required accept="image/jpeg,image/png" /></label>
        {idKind !== 'passport' && <label className={labelClass}>Photo du verso<input className={fieldClass} name="backFile" type="file" required accept="image/jpeg,image/png" /></label>}
        <small className={mutedClass}>Le passeport ne comporte qu’une photo ; la CNI et la carte de séjour exigent le recto et le verso.</small>
        <Button type="submit" disabled={busy}>Finaliser mon inscription</Button>
      </form>
      <button className={linkClass} disabled={busy} onClick={() => run(signOut, '', false)}>Se déconnecter</button>
    </section>
    </div>;
  return (
    <div className="flex min-h-[calc(100vh-131px)] items-stretch max-[760px]:min-h-[calc(100vh-106px)]">
      <aside className={`fixed bottom-0 left-0 top-[131px] z-[60] flex w-[258px] flex-col gap-[18px] overflow-y-auto bg-[linear-gradient(160deg,#08284d_0%,#0a2f5c_70%,#0c3c6d_100%)] px-4 py-[22px] text-[#f0f4f8] transition-transform duration-[250ms] ease-[ease] max-[900px]:w-[272px] max-[760px]:top-[106px] ${menuOpen ? 'max-[900px]:translate-x-0 max-[900px]:shadow-[0_18px_45px_#0a2f5c40]' : 'max-[900px]:-translate-x-full'}`}>
        <div className="flex flex-col gap-1.5 border-b border-[#ffffff1f] px-2 pb-4">
          <strong className="text-sm leading-[1.3]">{account.profile.full_name}</strong>
          <small className="break-all text-[10px] text-[#91a7be]">{account.email}</small>
          <span className={`${badgeClass} mt-1 ${kycBadgeStyles[kycStatus] ?? ''}`}>
            Dossier : {status[kycStatus] ?? kycStatus}
          </span>
        </div>
        <nav className="flex flex-col gap-1" aria-label="Sections de l’espace investisseur">
          {sections.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`flex w-full cursor-pointer items-center gap-[11px] rounded-lg px-[13px] py-[11px] text-left text-xs font-semibold leading-[1.35] text-[#c8d6e5] transition-colors duration-200 hover:bg-[#ffffff14] hover:text-white ${id === section ? 'bg-[#c9a227] text-[#102f52] hover:bg-[#dbb942]' : ''}`} onClick={() => { setSection(id); setMenuOpen(false); }} aria-current={id === section ? 'page' : undefined}>
              <Icon size={17} /> {label}
            </button>
          ))}
        </nav>
        <button className="flex cursor-pointer items-center gap-[11px] rounded-lg border border-[#ffffff2e] px-[13px] py-[11px] text-[11px] font-bold text-[#c8d6e5] transition-colors duration-200 hover:bg-[#ffffff14] hover:text-white disabled:cursor-not-allowed disabled:opacity-40" disabled={busy} onClick={() => run(signOut, '', false)}>
          <LogOut size={15} /> Se déconnecter
        </button>
      </aside>
      <div className="ml-[258px] flex min-w-0 max-w-[1140px] flex-1 flex-col gap-5 px-[30px] pb-[70px] pt-[28px] max-[900px]:ml-0 max-[900px]:px-[18px] max-[900px]:pb-[60px] max-[900px]:pt-[20px]">
        <div className="hidden items-center gap-3.5 text-sm font-extrabold leading-[1.6] text-[#0a2f5c] max-[900px]:flex">
          <button className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#e5eaf0] p-2 text-[#0a2f5c]" aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'} aria-expanded={menuOpen} onClick={() => setMenuOpen(v => !v)}>
            {menuOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
          <span>{sections.find(s => s.id === section)?.label}</span>
        </div>
        {menuOpen && <button className="fixed inset-0 z-[55] hidden cursor-pointer bg-[#0a2f5c59] max-[900px]:block" aria-label="Fermer le menu" onClick={() => setMenuOpen(false)} />}
        <p role="status" aria-live="polite" className="m-0 min-h-[18px]">{message}</p>
        {section === 'dashboard' && (() => {
          const pendingOrders = account.orders.filter(o => o.status === 'pending').length;
          const heldTitles = account.positions.reduce((n, p) => n + Number(p.available) + Number(p.reserved), 0);
          return <>
            <section className={`${panelClass} flex items-start justify-between gap-[18px] max-[900px]:flex-col`}>
              <div>
                <small className={eyebrowClass}>ESPACE INVESTISSEUR</small>
                <h2 className={`${headingClass} mt-1.5`}>Bonjour {account.profile.full_name}</h2>
                <p className={paraClass}>Vue d’ensemble de votre compte et de vos opérations.</p>
              </div>
              <span className={`${badgeClass} shrink-0 ${kycBadgeStyles[kycStatus] ?? 'bg-[#eef2f7] text-[#0a2f5c]'}`}>Dossier : {status[kycStatus] ?? kycStatus}</span>
            </section>
            {!account.activated && (
              <section className={panelClass}>
                <h2 className={headingClass}>Activation de votre compte</h2>
                <p className={paraClass}>Déposez au moins <strong>100 000 FCFA</strong> puis envoyez le numéro de série généré à votre agent sur WhatsApp. Votre compte sera activé dès la confirmation de l’agent, et vous pourrez investir sur la BRVM.</p>
                <Button onClick={() => setSection('operations')}>Effectuer mon dépôt d’activation</Button>
              </section>
            )}
            <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4 max-[900px]:grid-cols-2">
              <div className={statCardClass}><small className={statLabelClass}>Solde disponible</small><b className={statValueClass}>{fmt(Number(account.wallet.available))} FCFA</b></div>
              <div className={statCardClass}><small className={statLabelClass}>Montant réservé</small><b className={statValueClass}>{fmt(Number(account.wallet.reserved))} FCFA</b></div>
              <div className={statCardClass}><small className={statLabelClass}>Titres détenus</small><b className={statValueClass}>{fmt(heldTitles)}</b></div>
              <div className={statCardClass}><small className={statLabelClass}>Ordres en cours</small><b className={statValueClass}>{pendingOrders}</b></div>
              <div className={statCardClass}><small className={statLabelClass}>Pièces déposées</small><b className={statValueClass}>{account.documents.length}</b></div>
              <div className={statCardClass}><small className={statLabelClass}>Demandes d’opération</small><b className={statValueClass}>{account.operations.length}</b></div>
            </div>
            <section className={panelClass}>
              <h2 className={headingClass}>Dernières opérations</h2>
              {account.operations.slice(0, 4).map(o => <p key={o.id}>{opLabel(o)} · {o.amount ? fmt(Number(o.amount)) + ' FCFA · ' : ''}{opStatus(o)}</p>)}
              {!account.operations.length && <p className={paraClass}>Aucune opération enregistrée.</p>}
            </section>
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => setSection('ordres')}>Passer un ordre</Button>
              <Button onClick={() => setSection('operations')}>Recharger mon compte</Button>
              <Button onClick={() => setSection('documents')}>Déposer une pièce</Button>
              <Button onClick={() => setSection('releves')}>Télécharger mon relevé</Button>
            </div>
          </>;
        })()}
        {section === 'profil' && (
          <section className={panelClass} id="profil">
            <h2 className={headingClass}>Mon profil</h2>
            <p className={paraClass}>{account.email} · Adresse vérifiée</p>
            <form onSubmit={form(v => run(() => send({ action: 'profile', firstName: v.get('firstName'), lastName: v.get('lastName'), phone: v.get('phone'), country: v.get('country') }), 'Profil mis à jour.'))}>
              <label className={labelClass}>Prénoms<input className={fieldClass} name="firstName" defaultValue={account.profile.first_name} required minLength={1} maxLength={80} /></label>
              <label className={labelClass}>Nom<input className={fieldClass} name="lastName" defaultValue={account.profile.last_name} required minLength={1} maxLength={80} /></label>
              <label className={labelClass}>Téléphone au format international<input className={fieldClass} name="phone" type="tel" defaultValue={account.profile.phone ?? ''} maxLength={16} placeholder="+225…" /></label>
              <label className={labelClass}>Pays de résidence<select className={fieldClass} name="country" defaultValue={account.profile.country_code ?? ''} required><option value="" disabled>Choisir</option>{Object.entries(countries).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
              <Button type="submit" disabled={busy}>Enregistrer le profil</Button>
            </form>
            <h3 className={subheadingClass}>Pièce d’identité associée au compte</h3>
            {account.documents.some(d => ['passport', 'identity-card', 'residence-card'].includes(d.kind)) ? (
              <div className="flex flex-wrap gap-4">
                {account.documents.filter(d => ['passport', 'identity-card', 'residence-card'].includes(d.kind)).map(d => (
                  <div key={d.id} className="flex flex-col items-center gap-1.5 no-underline">
                    {d.mime_type === 'application/pdf'
                      ? <object className="h-[300px] w-full max-w-[420px] rounded-lg border border-[#e5eaf0] bg-[#f4f7fa]" data={`/api/investisseur/documents/${d.id}`} type="application/pdf" aria-label={`Pièce ${kinds[d.kind] ?? d.kind}`}><p className={mutedClass}>Aperçu PDF indisponible dans ce navigateur.</p></object>
                      : <img src={`/api/investisseur/documents/${d.id}`} alt={`Pièce ${kinds[d.kind] ?? d.kind}`} className="h-auto max-h-[280px] w-full max-w-[420px] rounded-lg border border-[#e5eaf0] bg-[#f4f7fa] object-contain" />}
                    <small className="text-[10px] font-semibold text-[#77818f]">{kinds[d.kind] ?? d.kind} · {status[d.status] ?? d.status}</small>
                  </div>
                ))}
              </div>
            ) : (
              <p className={mutedClass}>Aucune pièce d’identité déposée pour le moment.</p>
            )}
            <h3 className={subheadingClass}>Modifier le mot de passe</h3>
            <form onSubmit={e => {
              e.preventDefault();
              const f = e.currentTarget, v = new FormData(f);
              run(async () => {
                if (!isStrongPassword(String(v.get('next') ?? ''))) throw Error('Le nouveau mot de passe doit contenir au moins 8 caractères, une majuscule, une minuscule, un chiffre et un caractère spécial.');
                if (!(await authRequest('change-password', { currentPassword: v.get('current'), newPassword: v.get('next'), revokeOtherSessions: true })).ok) throw Error('Vérifiez le mot de passe actuel et le nouveau mot de passe.');
                f.reset();
              }, 'Mot de passe modifié. Les autres sessions ont été fermées.', false);
            }}>
              <label className={labelClass}>Mot de passe actuel<input className={fieldClass} type="password" name="current" required autoComplete="current-password" maxLength={128} /></label>
              <label className={labelClass}>Nouveau mot de passe<input className={fieldClass} type="password" name="next" required autoComplete="new-password" minLength={8} maxLength={128} /></label>
              <Button type="submit" disabled={busy}>Modifier</Button> <a href="/connexion">Mot de passe oublié</a>
            </form>
          </section>
        )}
        {section === 'ordres' && (
          <section className={panelClass} id="ordres">
            <h2 className={headingClass}>Portefeuille</h2>
            {Number(account.wallet.available) === 0 && Number(account.wallet.reserved) === 0 && <p className={paraClass}>Votre compte espèces sera ouvert dès la créditure de votre dépôt d’activation par votre agent.</p>}
            <p className={paraClass}>Disponible : <strong>{fmt(Number(account.wallet.available))} FCFA</strong> · Réservé : {fmt(Number(account.wallet.reserved))} FCFA</p>
            {account.positions.map(p => <div className={holdingClass} key={p.code}><b>{p.code}</b><span>{p.available} disponible(s) · {p.reserved} réservé(s)</span></div>)}
            {!account.positions.length && <p className={paraClass}>Aucun titre détenu.</p>}
            <h3 className={subheadingClass}>Passer un ordre</h3>
            {!account.activated ? (
              <p className={paraClass}>Votre compte doit être activé (dépôt d’activation de 100 000 FCFA minimum, à envoyer à votre agent) avant de passer un ordre.</p>
            ) : (
            <form onChange={() => setRequestId('')} onSubmit={form(() => {
              const id = requestId || crypto.randomUUID();
              setRequestId(id);
              run(async () => { await send({ action: 'order', requestId: id, code, side, orderType, quantity: qty, limit }); setRequestId(''); }, 'Ordre enregistré.');
            })}>
              <label className={labelClass}>Titre<select className={fieldClass} value={code} onChange={e => setCode(e.target.value)}>{titles.map(t => <option key={t.code} value={t.code}>{t.code} · {t.name}</option>)}</select></label>
              <label className={labelClass}>Sens<select className={fieldClass} value={side} onChange={e => setSide(e.target.value)}><option value="buy">Acheter</option><option value="sell">Vendre</option></select></label>
              <label className={labelClass}>Type<select className={fieldClass} value={orderType} onChange={e => setOrderType(e.target.value)}><option value="market">Au marché</option><option value="limit">À cours limité</option></select></label>
              {orderType === 'limit' && <label className={labelClass}>Cours limite en FCFA<input className={fieldClass} type="number" min="0.01" max="100000000" step="0.01" required value={limit || ''} onChange={e => setLimit(Number(e.target.value))} /></label>}
              <label className={labelClass}>Quantité<input className={fieldClass} type="number" required min={1} max={100000} value={qty || ''} onChange={e => setQty(Number(e.target.value))} /></label>
              <p className={paraClass}>Montant estimé : {fmt(gross)} FCFA · Frais estimés (1,30 %) : {fmt(gross * .013)} FCFA.</p>
              <Button type="submit" disabled={busy}>Valider l’ordre</Button>
            </form>
            )}
            <h3 className={subheadingClass}>Historique des ordres</h3>
            {account.orders.map(o => <div className={holdingClass} key={o.id}><b>{o.side === 'buy' ? 'Achat' : 'Vente'} · {o.code}</b><span>{o.quantity} titre(s) · {status[o.status] ?? o.status}</span><span>{fmt(Number(o.gross))} FCFA · frais {fmt(Number(o.fee))} FCFA</span>{o.status === 'pending' && <button className="flex cursor-pointer items-center gap-2.5 text-[#0a2f5c] disabled:cursor-not-allowed disabled:opacity-40" disabled={busy} onClick={() => run(() => send({ action: 'cancel', id: o.id }), 'Ordre annulé.')}>Annuler</button>}</div>)}
          </section>
        )}
        {section === 'operations' && (
          <section className={panelClass} id="operations">
            <h2 className={headingClass}>Dépôt et retrait</h2>
            <p className={paraClass}>Les demandes sont enregistrées puis traitées après vérification. Aucun transfert n’est exécuté automatiquement.</p>
            {!account.activated
              ? <p className={paraClass}>Compte non activé : déposez au moins <strong>100 000 FCFA</strong> puis envoyez le numéro de série à votre agent sur WhatsApp. Les recharges ultérieures commenceront à 10 000 FCFA.</p>
              : <p className={paraClass}>Les recharges de votre compte commencent à <strong>10 000 FCFA</strong>.</p>}
            <form onSubmit={form(v => run(async () => {
              const amount = Number(v.get('amount')), channel = String(v.get('channel'));
              const result = await send({ action: 'operation', kind, amount, channel }) as { serialCode?: string };
              if (kind === 'deposit' && result?.serialCode) setLastDeposit({ serial: result.serialCode, amount, channel });
            }, kind === 'deposit' ? 'Demande enregistrée : envoyez le numéro de série à votre agent sur WhatsApp.' : 'Demande enregistrée.'))}>
              <label className={labelClass}>Opération<select className={fieldClass} value={kind} onChange={e => { setKind(e.target.value); setLastDeposit(null); }}><option value="deposit">Dépôt</option><option value="withdrawal">Retrait</option></select></label>
              <label className={labelClass}>Canal<select className={fieldClass} name="channel"><option value="mobile_money">Mobile Money</option><option value="bank">Virement bancaire</option></select></label>
              <label className={labelClass}>Montant en FCFA<input className={fieldClass} name="amount" type="number" min={kind === 'deposit' ? (account.activated ? 10000 : 100000) : 1} required /></label>
              <Button type="submit" disabled={busy}>Enregistrer la demande</Button>
            </form>
            {lastDeposit && (
              <div className={holdingClass}>
                <b>Numéro de série : <code>{lastDeposit.serial}</code></b>
                <span>{fmt(lastDeposit.amount)} FCFA · {channelLabel(lastDeposit.channel)}</span>
                <span>En attente de confirmation de l’agent : envoyez ce numéro à votre agent par WhatsApp.</span>
                <a href={waLink(lastDeposit.serial, lastDeposit.amount, lastDeposit.channel, account.profile.full_name)} target="_blank" rel="noreferrer">Envoyer à mon agent sur WhatsApp</a>
              </div>
            )}
            {account.operations.map(o => <p key={o.id}>{opLabel(o)}{o.serial_code ? ` · ${o.serial_code}` : ''} · {o.amount ? fmt(Number(o.amount)) + ' FCFA · ' : ''}{opStatus(o)}</p>)}
          </section>
        )}
        {section === 'documents' && (
          <section className={panelClass} id="documents">
            <h2 className={headingClass}>Mes documents</h2>
            <p className={paraClass}>Dossier : {status[kycStatus]} · Utilisez uniquement des pièces fictives pour les essais.</p>
            <form onSubmit={form(v => run(async () => {
              const r = await fetch('/api/investisseur/documents', { method: 'POST', body: v });
              if (!r.ok) throw Error((await r.json().catch(() => ({}))).error || 'Dépôt indisponible.');
            }, 'Pièce enregistrée.'))}>
              <label className={labelClass}>Type de pièce<select className={fieldClass} name="kind">{Object.entries(kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
              <label className={labelClass}>Fichier (PDF, PNG ou JPEG, 4 Mio max.)<input className={fieldClass} name="file" type="file" required accept="application/pdf,image/jpeg,image/png" /></label>
              <Button type="submit" disabled={busy}>Déposer la pièce</Button>
            </form>
            {account.documents.map(d => <p key={d.id}>{kinds[d.kind] ?? d.kind} · {status[d.status] ?? d.status}</p>)}
            <button className={linkClass} disabled={busy} onClick={() => run(() => send({ action: 'kyc' }), 'Dossier transmis pour contrôle.')}>Soumettre le dossier</button>
          </section>
        )}
        {section === 'releves' && (
          <section className={panelClass} id="releves">
            <h2 className={headingClass}>Relevés et attestations</h2>
            <a href="/api/investisseur/releve">Télécharger le relevé (CSV)</a>
            <button className={linkClass} disabled={busy} onClick={() => run(() => send({ action: 'operation', kind: 'certificate' }), 'Demande d’attestation enregistrée.')}>Demander une attestation</button>
          </section>
        )}
        {section === 'assistance' && (
          <section className={panelClass}>
            <h2 className={headingClass}>Assistance</h2>
            <form onSubmit={e => { e.preventDefault(); const f = e.currentTarget; const v = new FormData(f); run(async () => { await send({ action: 'support', message: v.get('message') }); f.reset(); }, 'Demande enregistrée dans votre espace.'); }}>
              <label className={labelClass}>Votre question<textarea className={fieldClass} name="message" minLength={10} maxLength={3000} required /></label>
              <Button type="submit" disabled={busy}>Enregistrer la demande</Button>
            </form>
          </section>
        )}
      </div>
    </div>
  );
}
