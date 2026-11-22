'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, CircleAlert, CircleCheck, Eye, EyeOff, ShieldCheck, X } from 'lucide-react';
import { Button } from '../components/ui/button';
import MobilePaymentLogos from '../components/mobile-payment-logos';
import { authRequest, authSession } from './account-client';
import { isStrongPassword } from '../lib/onboarding';

const labels = { login: 'Se connecter', verify: 'Vérifier mon e-mail', forgot: 'Recevoir un code', reset: 'Réinitialiser le mot de passe' };
type Mode = keyof typeof labels;

export default function LoginForm() {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [toast, setToast] = useState('');
  const [toastError, setToastError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  function feedback(info: string, isError = false) { setMessage(info); setToast(info); setToastError(isError); }
  function change(next: Mode, info = '') { setMode(next); if (info) feedback(info); else setMessage(''); }
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 8000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const address = email.trim();
    const password = String(values.get('password') ?? '');
    const otp = String(values.get('otp') ?? '');
    setBusy(true); setMessage(''); setToast('');
    try {
      if (mode === 'login') {
        const result = await authRequest('sign-in/email', { email: address, password });
        if (result.ok) {
          const session = await authSession();
          if (!session.ok || !session.user) {
            feedback('Connexion reçue, mais la session n\'a pas pu être confirmée. Réessayez.', true);
            setBusy(false);
            return;
          }
          if (!session.emailVerified) {
            change('verify', 'Confirmez votre adresse e-mail avec le code reçu pour accéder à votre espace.');
            setBusy(false);
            return;
          }
          feedback('Connexion réussie. Ouverture de votre espace…');
          await new Promise((resolve) => window.setTimeout(resolve, 1000));
          window.location.assign('/espace');
          return;
        }
        if (result.code === 'EMAIL_NOT_VERIFIED') change('verify', 'Confirmez votre adresse avec le code reçu.');
        else feedback(result.status === 401 ? 'Adresse e-mail ou mot de passe incorrect.' : 'Connexion impossible. Réessayez dans un instant.', true);
      } else if (mode === 'verify') {
        const result = await authRequest('email-otp/verify-email', { email: address, otp });
        if (!result.ok) { feedback('Code incorrect ou expiré.', true); setBusy(false); return; }
        change('login', 'Adresse confirmée. Connectez-vous pour poursuivre.');
      } else if (mode === 'forgot') {
        const result = await authRequest('email-otp/request-password-reset', { email: address });
        if (!result.ok && result.code !== 'USER_NOT_FOUND') throw Error();
        change('reset', 'Si un compte correspond à cette adresse, un code a été envoyé.');
      } else {
        if (!isStrongPassword(password)) {
          feedback('Le nouveau mot de passe doit contenir au moins 8 caractères, une majuscule, une minuscule, un chiffre et un caractère spécial.', true);
          setBusy(false);
          return;
        }
        const result = await authRequest('email-otp/reset-password', { email: address, otp, password });
        if (!result.ok) { feedback('Réinitialisation impossible. Vérifiez le code ou demandez-en un nouveau.', true); setBusy(false); return; }
        change('login', 'Mot de passe réinitialisé. Reconnectez-vous.');
      }
    } catch { feedback('Service temporairement indisponible. Réessayez dans un instant.', true); }
    finally { setBusy(false); }
  }
  async function resend() {
    setBusy(true);
    try {
      const result = await authRequest('email-otp/send-verification-otp', { email: email.trim(), type: 'email-verification' });
      feedback(result.status === 429 ? 'Patientez avant de demander un nouveau code.' : 'Si un nouveau code a été envoyé, utilisez le dernier reçu.', result.status === 429);
    } catch { feedback('Impossible de demander un code pour le moment.', true); }
    finally { setBusy(false); }
  }
  return <div className="form-layout">
    <div><span className="eyebrow">BIENVENUE CHEZ BVRM INVESTISSEMENT</span><h1>Retrouvez votre<br />espace investisseur.</h1>
      <p>Un compte titres, une région d’opportunités.</p><div className="onboarding-points"><p><ShieldCheck /> Accès réservé à votre compte vérifié.</p></div><MobilePaymentLogos />
    </div>
    <div className="panel form-panel">
      <form key={mode} onSubmit={submit}>
        <h2>{mode === 'login' ? 'Connexion' : labels[mode]}</h2>
        <label>Adresse e-mail<input type="email" required maxLength={254} autoComplete="email" placeholder="vous@exemple.com" value={email} onChange={e => setEmail(e.target.value)} suppressHydrationWarning /></label>
        {(mode === 'verify' || mode === 'reset') && <label>Code reçu par e-mail<input name="otp" required pattern="[0-9]{6}" inputMode="numeric" autoComplete="one-time-code" maxLength={6} suppressHydrationWarning /></label>}
        {(mode === 'login' || mode === 'reset') && <label>{mode === 'reset' ? 'Nouveau mot de passe' : 'Mot de passe'}<div className="password-input-row"><input type={showPassword ? 'text' : 'password'} name="password" required minLength={mode === 'reset' ? 8 : undefined} maxLength={128} aria-describedby={mode === 'reset' ? 'reset-password-requirements' : undefined} autoComplete={mode === 'reset' ? 'new-password' : 'current-password'} suppressHydrationWarning /><button type="button" className="password-toggle" onClick={() => setShowPassword(visible => !visible)} aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} suppressHydrationWarning>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>}
        {message && <p className={toastError ? 'login-error' : 'muted'} role={toastError ? 'alert' : 'status'}>{message}</p>}
        <Button type="submit" disabled={busy} suppressHydrationWarning>{busy ? 'Patientez…' : labels[mode]} <ArrowRight size={16} /></Button>
      </form>
      {mode === 'verify' && <button type="button" className="link" disabled={busy || !email} onClick={resend} suppressHydrationWarning>Renvoyer le code</button>}
      {(mode === 'login' || mode === 'reset') && <button type="button" className="link" disabled={busy} onClick={() => change('forgot')} suppressHydrationWarning>{mode === 'reset' ? 'Demander un autre code' : 'Mot de passe oublié'}</button>}
      {mode !== 'login' && <button type="button" className="link" disabled={busy} onClick={() => change('login')} suppressHydrationWarning>Revenir à la connexion</button>}
      <a className="link" href="/inscription" suppressHydrationWarning>Ouvrir un compte</a>
    </div>
    {toast && typeof document !== 'undefined' && createPortal(<div className={`toast ${toastError ? 'toast-error' : 'toast-success'}`} role={toastError ? 'alert' : 'status'}><span className="toast-icon">{toastError ? <CircleAlert size={20} /> : <CircleCheck size={20} />}</span>{toast}<button type="button" onClick={() => setToast('')} aria-label="Fermer le message"><X size={17} /></button></div>, document.body)}
  </div>;
}
