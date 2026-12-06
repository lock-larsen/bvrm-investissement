'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, CircleAlert, CircleCheck, Eye, EyeOff, Loader2, ShieldCheck, X } from 'lucide-react';
import { Button } from '../components/ui/button';
import MobilePaymentLogos from '../components/mobile-payment-logos';
import { authRequest, authSession } from './account-client';
import { isStrongPassword } from '../lib/onboarding';

const labels = { login: 'Se connecter', verify: 'Vérifier mon e-mail', forgot: 'Recevoir un code', reset: 'Réinitialiser le mot de passe' };
const eyebrowClass = 'mb-3 block text-[8px] font-[750] tracking-[1.6px] text-[#a4862a]';
const h1Class = 'text-[46px] leading-[1.2] tracking-[-0.035em] text-[#0a2f5c] max-[760px]:text-[37px]';
const h2Class = 'text-[25px] font-bold leading-[1.2] tracking-[-0.035em] text-[#0a2f5c]';
const labelClass = 'my-[15px] block text-[11px] text-[#52677f]';
const fieldClass = 'mt-[7px] block w-full rounded-md border border-[#e0e7ee] bg-white px-[13px] py-3 text-xs text-[#374151] focus-ring';
const mutedClass = 'my-4 text-[11px] leading-[1.8] text-[#8b98a7]';
const linkClass = 'mt-[23px] flex cursor-pointer items-center gap-[9px] text-[10px] font-bold text-[#0a2f5c] focus-ring disabled:cursor-not-allowed disabled:opacity-40';
const toggleClass = 'absolute right-1.5 top-1/2 grid -translate-y-1/2 cursor-pointer place-items-center rounded-[5px] p-2 text-[#687789] hover:bg-[#edf2f7] hover:text-[#0a2f5c] focus-ring';
type Mode = keyof typeof labels;

export default function LoginForm() {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [toast, setToast] = useState('');
  const [toastError, setToastError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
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
    let opening = false;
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
          opening = true;
          setRedirecting(true);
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
    finally { if (!opening) setBusy(false); }
  }
  async function resend() {
    setBusy(true);
    try {
      const result = await authRequest('email-otp/send-verification-otp', { email: email.trim(), type: 'email-verification' });
      feedback(result.status === 429 ? 'Patientez avant de demander un nouveau code.' : 'Si un nouveau code a été envoyé, utilisez le dernier reçu.', result.status === 429);
    } catch { feedback('Impossible de demander un code pour le moment.', true); }
    finally { setBusy(false); }
  }
  const toastClass = `fixed bottom-[25px] left-1/2 z-[100] flex w-[90%] max-w-[620px] -translate-x-1/2 items-center gap-3 rounded-[10px] border bg-white px-[22px] py-[19px] text-xs shadow-[0_10px_50px_#0a2f5c30] ${toastError ? 'border-[#efc3bf] bg-[#fffafa] text-[#8a1c13]' : 'border-[#c9e8d1] text-[#0a2f5c]'}`;
  return <div className="mt-[55px] grid grid-cols-2 gap-[95px] max-[1000px]:gap-10 max-[760px]:mt-5 max-[760px]:grid-cols-1 max-[760px]:gap-[25px]">
    <div><span className={eyebrowClass}>BIENVENUE CHEZ BVRM INVESTISSEMENT</span><h1 className={h1Class}>Retrouvez votre<br />espace investisseur.</h1>
      <p className="text-[#77818f]">Un compte titres, une région d’opportunités.</p><div className="my-[35px] max-[760px]:my-[25px]"><p className="my-[19px] flex items-center gap-3 text-[13px] text-[#53677e] max-[760px]:text-[11px]"><ShieldCheck className="w-5 shrink-0 text-[#c9a227]" /> Accès réservé à votre compte vérifié.</p></div><MobilePaymentLogos />
    </div>
    <div className="rounded-xl border border-[#e5eaf0] bg-white p-[35px] shadow-[0_4px_25px_#0a2f5c03] max-[760px]:px-[21px] max-[760px]:py-[25px]">
      <form key={mode} onSubmit={submit}>
        <h2 className={h2Class}>{mode === 'login' ? 'Connexion' : labels[mode]}</h2>
        <label className={labelClass}>Adresse e-mail<input className={fieldClass} type="email" required maxLength={254} autoComplete="email" placeholder="vous@exemple.com" value={email} onChange={e => setEmail(e.target.value)} suppressHydrationWarning /></label>
        {(mode === 'verify' || mode === 'reset') && <label className={labelClass}>Code reçu par e-mail<input className={fieldClass} name="otp" required pattern="[0-9]{6}" inputMode="numeric" autoComplete="one-time-code" maxLength={6} suppressHydrationWarning /></label>}
        {(mode === 'login' || mode === 'reset') && <label className={labelClass}>{mode === 'reset' ? 'Nouveau mot de passe' : 'Mot de passe'}<div className="relative flex items-center"><input className={`${fieldClass} pr-12`} type={showPassword ? 'text' : 'password'} name="password" required minLength={mode === 'reset' ? 8 : undefined} maxLength={128} aria-describedby={mode === 'reset' ? 'reset-password-requirements' : undefined} autoComplete={mode === 'reset' ? 'new-password' : 'current-password'} suppressHydrationWarning /><button type="button" className={toggleClass} onClick={() => setShowPassword(visible => !visible)} aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} suppressHydrationWarning>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>}
        {message && <p className={toastError ? 'rounded-md border border-[#f1c4bf] bg-[#fff7f6] px-3 py-2.5 text-xs text-[#b42318]' : mutedClass} role={toastError ? 'alert' : 'status'}>{message}</p>}
        <Button type="submit" disabled={busy || redirecting} suppressHydrationWarning>
          {busy || redirecting ? (redirecting ? 'Ouverture de votre espace…' : 'Patientez…') : labels[mode]}
          {busy || redirecting ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
        </Button>
      </form>
      {mode === 'verify' && <button type="button" className={linkClass} disabled={busy || !email} onClick={resend} suppressHydrationWarning>Renvoyer le code</button>}
      {(mode === 'login' || mode === 'reset') && <button type="button" className={linkClass} disabled={busy} onClick={() => change('forgot')} suppressHydrationWarning>{mode === 'reset' ? 'Demander un autre code' : 'Mot de passe oublié'}</button>}
      {mode !== 'login' && <button type="button" className={linkClass} disabled={busy} onClick={() => change('login')} suppressHydrationWarning>Revenir à la connexion</button>}
      <a className={linkClass} href="/inscription" suppressHydrationWarning>Ouvrir un compte</a>
    </div>
    {toast && typeof document !== 'undefined' && createPortal(<div className={toastClass} role={toastError ? 'alert' : 'status'}><span className={toastError ? 'text-[#b42318]' : 'text-[#16803c]'}>{toastError ? <CircleAlert size={20} /> : <CircleCheck size={20} />}</span>{toast}<button type="button" className="ml-auto cursor-pointer focus-ring" onClick={() => setToast('')} aria-label="Fermer le message"><X size={17} /></button></div>, document.body)}
  </div>;
}
