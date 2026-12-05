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
const kycBadgeClass: Record<string, string> = { approved: 'approved', submitted: 'submitted', rejected: 'rejected' };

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
  if (!account) return <p role="status">{message || 'Chargement de votre espace…'}</p>;
  if (!account.profile?.registration_complete) return <div className="dashboard-gate">
    <p role="status" aria-live="polite">{message}</p>
    <section className="panel" id="finalisation">
      <h2>Finalisez l’ouverture de votre compte</h2>
      <p>Dernière étape : déposez une pièce d’identité. Une fois enregistrée, elle rejoint votre dossier et votre espace s’ouvre.</p>
      <form onSubmit={form(v => run(async () => {
        v.set('action', 'onboarding');
        const r = await fetch('/api/investisseur/documents', { method: 'POST', body: v });
        const result = await r.json().catch(() => null);
        if (!r.ok || result?.onboardingComplete !== true) throw Error(result?.error || 'Le dépôt n’a pas pu être confirmé. Réessayez.');
      }, 'Pièce déposée : ouverture finalisée. Ouverture de votre espace…'))}>
        <label>Prénoms<input name="firstName" required minLength={1} maxLength={80} placeholder="Vos prénoms" defaultValue={account.profile?.first_name ?? account.name?.split(/\s+/)[0] ?? ''} /></label>
        <label>Nom<input name="lastName" required minLength={1} maxLength={80} placeholder="Votre nom de famille" defaultValue={account.profile?.last_name ?? account.name?.split(/\s+/).slice(1).join(' ')} /></label>
        <label>Pays de résidence<select name="country" defaultValue={account.profile?.country_code ?? 'CI'} required>{Object.entries(countries).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label>Téléphone au format international<input name="phone" type="tel" required pattern="\+[1-9][0-9]{7,14}" maxLength={16} placeholder="+225…" defaultValue={account.profile?.phone ?? '+225'} /></label>
        <label>Type de pièce d’identité<select name="kind" value={idKind} onChange={e => setIdKind(e.target.value)} required>{['identity-card','passport','residence-card'].map(key => <option key={key} value={key}>{kinds[key]}</option>)}</select></label>
        <label>Photo du recto<input name="frontFile" type="file" required accept="image/jpeg,image/png" /></label>
        {idKind !== 'passport' && <label>Photo du verso<input name="backFile" type="file" required accept="image/jpeg,image/png" /></label>}
        <small className="muted">Le passeport ne comporte qu’une photo ; la CNI et la carte de séjour exigent le recto et le verso.</small>
        <Button type="submit" disabled={busy}>Finaliser mon inscription</Button>
      </form>
      <button className="link" disabled={busy} onClick={() => run(signOut, '', false)}>Se déconnecter</button>
    </section>
    </div>;
  return (
    <div className="dashboard-shell">
      <aside className={menuOpen ? 'dashboard-sidebar open' : 'dashboard-sidebar'}>
        <div className="dashboard-brand">
          <strong>{account.profile.full_name}</strong>
          <small>{account.email}</small>
          <span className={`kyc-badge ${kycBadgeClass[kycStatus] ?? ''}`}>
            Dossier : {status[kycStatus] ?? kycStatus}
          </span>
        </div>
        <nav className="dashboard-nav" aria-label="Sections de l’espace investisseur">
          {sections.map(({ id, label, icon: Icon }) => (
            <button key={id} className={id === section ? 'active' : ''} onClick={() => { setSection(id); setMenuOpen(false); }} aria-current={id === section ? 'page' : undefined}>
              <Icon size={17} /> {label}
            </button>
          ))}
        </nav>
        <button className="dashboard-signout" disabled={busy} onClick={() => run(signOut, '', false)}>
          <LogOut size={15} /> Se déconnecter
        </button>
      </aside>
      <div className="dashboard-main">
        <div className="dashboard-topbar">
          <button className="dashboard-toggle" aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'} aria-expanded={menuOpen} onClick={() => setMenuOpen(v => !v)}>
            {menuOpen ? <X size={19} /> : <Menu size={19} />}
          </button>
          <span>{sections.find(s => s.id === section)?.label}</span>
        </div>
        {menuOpen && <button className="dashboard-backdrop" aria-label="Fermer le menu" onClick={() => setMenuOpen(false)} />}
        <p role="status" aria-live="polite">{message}</p>
        {section === 'dashboard' && (() => {
          const pendingOrders = account.orders.filter(o => o.status === 'pending').length;
          const heldTitles = account.positions.reduce((n, p) => n + Number(p.available) + Number(p.reserved), 0);
          return <>
            <section className="panel dashboard-welcome">
              <div>
                <small className="eyebrow">ESPACE INVESTISSEUR</small>
                <h2>Bonjour {account.profile.full_name}</h2>
                <p>Vue d’ensemble de votre compte et de vos opérations.</p>
              </div>
              <span className={`kyc-badge ${kycBadgeClass[kycStatus] ?? ''}`}>Dossier : {status[kycStatus] ?? kycStatus}</span>
            </section>
            {!account.activated && (
              <section className="panel">
                <h2>Activation de votre compte</h2>
                <p>Déposez au moins <strong>100 000 FCFA</strong> puis envoyez le numéro de série généré à votre agent sur WhatsApp. Votre compte sera activé dès la confirmation de l’agent, et vous pourrez investir sur la BRVM.</p>
                <Button onClick={() => setSection('operations')}>Effectuer mon dépôt d’activation</Button>
              </section>
            )}
            <div className="dashboard-stats">
              <div className="stat-card"><small>Solde disponible</small><b>{fmt(Number(account.wallet.available))} FCFA</b></div>
              <div className="stat-card"><small>Montant réservé</small><b>{fmt(Number(account.wallet.reserved))} FCFA</b></div>
              <div className="stat-card"><small>Titres détenus</small><b>{fmt(heldTitles)}</b></div>
              <div className="stat-card"><small>Ordres en cours</small><b>{pendingOrders}</b></div>
              <div className="stat-card"><small>Pièces déposées</small><b>{account.documents.length}</b></div>
              <div className="stat-card"><small>Demandes d’opération</small><b>{account.operations.length}</b></div>
            </div>
            <section className="panel">
              <h2>Dernières opérations</h2>
              {account.operations.slice(0, 4).map(o => <p key={o.id}>{opLabel(o)} · {o.amount ? fmt(Number(o.amount)) + ' FCFA · ' : ''}{opStatus(o)}</p>)}
              {!account.operations.length && <p>Aucune opération enregistrée.</p>}
            </section>
            <div className="dashboard-quick">
              <Button onClick={() => setSection('ordres')}>Passer un ordre</Button>
              <Button onClick={() => setSection('operations')}>Recharger mon compte</Button>
              <Button onClick={() => setSection('documents')}>Déposer une pièce</Button>
              <Button onClick={() => setSection('releves')}>Télécharger mon relevé</Button>
            </div>
          </>;
        })()}
        {section === 'profil' && (
          <section className="panel" id="profil">
            <h2>Mon profil</h2>
            <p>{account.email} · Adresse vérifiée</p>
            <form onSubmit={form(v => run(() => send({ action: 'profile', firstName: v.get('firstName'), lastName: v.get('lastName'), phone: v.get('phone'), country: v.get('country') }), 'Profil mis à jour.'))}>
              <label>Prénoms<input name="firstName" defaultValue={account.profile.first_name} required minLength={1} maxLength={80} /></label>
              <label>Nom<input name="lastName" defaultValue={account.profile.last_name} required minLength={1} maxLength={80} /></label>
              <label>Téléphone au format international<input name="phone" type="tel" defaultValue={account.profile.phone ?? ''} maxLength={16} placeholder="+225…" /></label>
              <label>Pays de résidence<select name="country" defaultValue={account.profile.country_code ?? ''} required><option value="" disabled>Choisir</option>{Object.entries(countries).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
              <Button type="submit" disabled={busy}>Enregistrer le profil</Button>
            </form>
            <h3>Pièce d’identité associée au compte</h3>
            {account.documents.some(d => ['passport', 'identity-card', 'residence-card'].includes(d.kind)) ? (
              <div className="doc-preview">
                {account.documents.filter(d => ['passport', 'identity-card', 'residence-card'].includes(d.kind)).map(d => (
                  <div key={d.id} className="doc-thumb">
                    {d.mime_type === 'application/pdf'
                      ? <object className="doc-frame" data={`/api/investisseur/documents/${d.id}`} type="application/pdf" aria-label={`Pièce ${kinds[d.kind] ?? d.kind}`}><p className="muted">Aperçu PDF indisponible dans ce navigateur.</p></object>
                      : <img src={`/api/investisseur/documents/${d.id}`} alt={`Pièce ${kinds[d.kind] ?? d.kind}`} className="doc-frame" />}
                    <small>{kinds[d.kind] ?? d.kind} · {status[d.status] ?? d.status}</small>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted">Aucune pièce d’identité déposée pour le moment.</p>
            )}
            <h3>Modifier le mot de passe</h3>
            <form onSubmit={e => {
              e.preventDefault();
              const f = e.currentTarget, v = new FormData(f);
              run(async () => {
                if (!isStrongPassword(String(v.get('next') ?? ''))) throw Error('Le nouveau mot de passe doit contenir au moins 8 caractères, une majuscule, une minuscule, un chiffre et un caractère spécial.');
                if (!(await authRequest('change-password', { currentPassword: v.get('current'), newPassword: v.get('next'), revokeOtherSessions: true })).ok) throw Error('Vérifiez le mot de passe actuel et le nouveau mot de passe.');
                f.reset();
              }, 'Mot de passe modifié. Les autres sessions ont été fermées.', false);
            }}>
              <label>Mot de passe actuel<input type="password" name="current" required autoComplete="current-password" maxLength={128} /></label>
              <label>Nouveau mot de passe<input type="password" name="next" required autoComplete="new-password" minLength={8} maxLength={128} /></label>
              <Button type="submit" disabled={busy}>Modifier</Button> <a href="/connexion">Mot de passe oublié</a>
            </form>
          </section>
        )}
        {section === 'ordres' && (
          <section className="panel" id="ordres">
            <h2>Portefeuille</h2>
            {Number(account.wallet.available) === 0 && Number(account.wallet.reserved) === 0 && <p>Votre compte espèces sera ouvert dès la créditure de votre dépôt d’activation par votre agent.</p>}
            <p>Disponible : <strong>{fmt(Number(account.wallet.available))} FCFA</strong> · Réservé : {fmt(Number(account.wallet.reserved))} FCFA</p>
            {account.positions.map(p => <div className="holding" key={p.code}><b>{p.code}</b><span>{p.available} disponible(s) · {p.reserved} réservé(s)</span></div>)}
            {!account.positions.length && <p>Aucun titre détenu.</p>}
            <h3>Passer un ordre</h3>
            {!account.activated ? (
              <p>Votre compte doit être activé (dépôt d’activation de 100 000 FCFA minimum, à envoyer à votre agent) avant de passer un ordre.</p>
            ) : (
            <form onChange={() => setRequestId('')} onSubmit={form(() => {
              const id = requestId || crypto.randomUUID();
              setRequestId(id);
              run(async () => { await send({ action: 'order', requestId: id, code, side, orderType, quantity: qty, limit }); setRequestId(''); }, 'Ordre enregistré.');
            })}>
              <label>Titre<select value={code} onChange={e => setCode(e.target.value)}>{titles.map(t => <option key={t.code} value={t.code}>{t.code} · {t.name}</option>)}</select></label>
              <label>Sens<select value={side} onChange={e => setSide(e.target.value)}><option value="buy">Acheter</option><option value="sell">Vendre</option></select></label>
              <label>Type<select value={orderType} onChange={e => setOrderType(e.target.value)}><option value="market">Au marché</option><option value="limit">À cours limité</option></select></label>
              {orderType === 'limit' && <label>Cours limite en FCFA<input type="number" min="0.01" max="100000000" step="0.01" required value={limit || ''} onChange={e => setLimit(Number(e.target.value))} /></label>}
              <label>Quantité<input type="number" required min={1} max={100000} value={qty || ''} onChange={e => setQty(Number(e.target.value))} /></label>
              <p>Montant estimé : {fmt(gross)} FCFA · Frais estimés (1,30 %) : {fmt(gross * .013)} FCFA.</p>
              <Button type="submit" disabled={busy}>Valider l’ordre</Button>
            </form>
            )}
            <h3>Historique des ordres</h3>
            {account.orders.map(o => <div className="holding" key={o.id}><b>{o.side === 'buy' ? 'Achat' : 'Vente'} · {o.code}</b><span>{o.quantity} titre(s) · {status[o.status] ?? o.status}</span><span>{fmt(Number(o.gross))} FCFA · frais {fmt(Number(o.fee))} FCFA</span>{o.status === 'pending' && <button disabled={busy} onClick={() => run(() => send({ action: 'cancel', id: o.id }), 'Ordre annulé.')}>Annuler</button>}</div>)}
          </section>
        )}
        {section === 'operations' && (
          <section className="panel" id="operations">
            <h2>Dépôt et retrait</h2>
            <p>Les demandes sont enregistrées puis traitées après vérification. Aucun transfert n’est exécuté automatiquement.</p>
            {!account.activated
              ? <p>Compte non activé : déposez au moins <strong>100 000 FCFA</strong> puis envoyez le numéro de série à votre agent sur WhatsApp. Les recharges ultérieures commenceront à 10 000 FCFA.</p>
              : <p>Les recharges de votre compte commencent à <strong>10 000 FCFA</strong>.</p>}
            <form onSubmit={form(v => run(async () => {
              const amount = Number(v.get('amount')), channel = String(v.get('channel'));
              const result = await send({ action: 'operation', kind, amount, channel }) as { serialCode?: string };
              if (kind === 'deposit' && result?.serialCode) setLastDeposit({ serial: result.serialCode, amount, channel });
            }, kind === 'deposit' ? 'Demande enregistrée : envoyez le numéro de série à votre agent sur WhatsApp.' : 'Demande enregistrée.'))}>
              <label>Opération<select value={kind} onChange={e => { setKind(e.target.value); setLastDeposit(null); }}><option value="deposit">Dépôt</option><option value="withdrawal">Retrait</option></select></label>
              <label>Canal<select name="channel"><option value="mobile_money">Mobile Money</option><option value="bank">Virement bancaire</option></select></label>
              <label>Montant en FCFA<input name="amount" type="number" min={kind === 'deposit' ? (account.activated ? 10000 : 100000) : 1} required /></label>
              <Button type="submit" disabled={busy}>Enregistrer la demande</Button>
            </form>
            {lastDeposit && (
              <div className="holding">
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
          <section className="panel" id="documents">
            <h2>Mes documents</h2>
            <p>Dossier : {status[kycStatus]} · Utilisez uniquement des pièces fictives pour les essais.</p>
            <form onSubmit={form(v => run(async () => {
              const r = await fetch('/api/investisseur/documents', { method: 'POST', body: v });
              if (!r.ok) throw Error((await r.json().catch(() => ({}))).error || 'Dépôt indisponible.');
            }, 'Pièce enregistrée.'))}>
              <label>Type de pièce<select name="kind">{Object.entries(kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
              <label>Fichier (PDF, PNG ou JPEG, 4 Mio max.)<input name="file" type="file" required accept="application/pdf,image/jpeg,image/png" /></label>
              <Button type="submit" disabled={busy}>Déposer la pièce</Button>
            </form>
            {account.documents.map(d => <p key={d.id}>{kinds[d.kind] ?? d.kind} · {status[d.status] ?? d.status}</p>)}
            <button className="link" disabled={busy} onClick={() => run(() => send({ action: 'kyc' }), 'Dossier transmis pour contrôle.')}>Soumettre le dossier</button>
          </section>
        )}
        {section === 'releves' && (
          <section className="panel" id="releves">
            <h2>Relevés et attestations</h2>
            <a href="/api/investisseur/releve">Télécharger le relevé (CSV)</a>
            <button className="link" disabled={busy} onClick={() => run(() => send({ action: 'operation', kind: 'certificate' }), 'Demande d’attestation enregistrée.')}>Demander une attestation</button>
          </section>
        )}
        {section === 'assistance' && (
          <section className="panel">
            <h2>Assistance</h2>
            <form onSubmit={e => { e.preventDefault(); const f = e.currentTarget; const v = new FormData(f); run(async () => { await send({ action: 'support', message: v.get('message') }); f.reset(); }, 'Demande enregistrée dans votre espace.'); }}>
              <label>Votre question<textarea name="message" minLength={10} maxLength={3000} required /></label>
              <Button type="submit" disabled={busy}>Enregistrer la demande</Button>
            </form>
          </section>
        )}
      </div>
    </div>
  );
}
