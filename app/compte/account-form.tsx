'use client';

import { useState, type FormEvent } from 'react';

type Mode = 'signup' | 'verify' | 'login' | 'forgot' | 'reset';
const titles: Record<Mode, string> = {
  signup: 'Créer un compte', verify: 'Vérifier mon e-mail', login: 'Connexion',
  forgot: 'Mot de passe oublié', reset: 'Réinitialiser mon mot de passe',
};

export async function authRequest(path: string, body: Record<string, unknown>) {
  const response = await fetch('/api/auth/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body), cache: 'no-store',
  });
  return { ok: response.ok, code: (await response.json().catch(() => ({}))).code };
}

export default function AccountForm({ initialMode = 'login' }: { initialMode?: Mode }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  function switchTo(next: Mode, info = '') {
    setMode(next);
    setMessage(info);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const address = email.trim();
    const password = String(values.get('password') ?? '');
    const otp = String(values.get('otp') ?? '');
    setBusy(true);
    setMessage('');
    try {
      if (mode === 'signup') {
        const result = await authRequest('sign-up/email', {
          name: String(values.get('name') ?? '').trim(), email: address, password,
        });
        if (!result.ok && !['USER_ALREADY_EXISTS', 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL'].includes(result.code)) throw Error();
        switchTo('verify', 'Si un code a été envoyé, saisissez-le ci-dessous.');
      } else if (mode === 'verify') {
        if (!(await authRequest('email-otp/verify-email', { email: address, otp })).ok) {
          setMessage('Ce code est incorrect ou expiré. Vous pouvez en demander un autre.');
          return;
        }
        switchTo('login', 'Adresse vérifiée. Votre compte est créé, vous pouvez vous connecter.');
      } else if (mode === 'login') {
        const result = await authRequest('sign-in/email', { email: address, password });
        if (result.ok) window.location.assign('/espace');
        else if (result.code === 'EMAIL_NOT_VERIFIED') switchTo('verify', 'Confirmez votre adresse avec le code reçu.');
        else setMessage('Connexion impossible. Vérifiez vos identifiants.');
      } else if (mode === 'forgot') {
        const result = await authRequest('email-otp/request-password-reset', { email: address });
        if (!result.ok && !['USER_NOT_FOUND', 'EMAIL_NOT_FOUND'].includes(result.code)) throw Error();
        switchTo('reset', 'Si cette adresse est associée à un compte, un code lui a été envoyé.');
      } else {
        if (!(await authRequest('email-otp/reset-password', { email: address, otp, password })).ok) {
          setMessage('Réinitialisation impossible. Vérifiez le code ou demandez-en un nouveau.');
          return;
        }
        switchTo('login', 'Mot de passe réinitialisé. Reconnectez-vous.');
      }
    } catch {
      setMessage('Impossible de terminer cette opération. Réessayez dans un instant.');
    } finally { setBusy(false); }
  }
  async function resend() {
    if (busy) return;
    setBusy(true);
    try {
      await authRequest('email-otp/send-verification-otp', { email: email.trim(), type: 'email-verification' });
      setMessage('Si un nouveau code a été envoyé, il remplace le précédent.');
    } catch { setMessage('Impossible de demander un autre code pour le moment.'); }
    finally { setBusy(false); }
  }
  return <>
    <h1>{titles[mode]}</h1>
    <form key={mode} onSubmit={submit}>
      {mode === 'signup' && <label>Nom complet<input name="name" required minLength={2} maxLength={120} autoComplete="name" /></label>}
      <label>Adresse e-mail<input type="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></label>
      {(mode === 'verify' || mode === 'reset') && <label>Code reçu par e-mail<input name="otp" required inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" /></label>}
      {(mode === 'signup' || mode === 'login' || mode === 'reset') && <label>Mot de passe<input name="password" required type="password" minLength={mode === 'login' ? undefined : 12} maxLength={128} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>}
      <button className="text-button" disabled={busy}>{busy ? 'Patientez…' : titles[mode]}</button>
    </form>
    {message && <p role="status">{message}</p>}
    {mode === 'verify' && <button className="link" disabled={busy || !email} onClick={resend}>Renvoyer le code</button>}
    {mode !== 'signup' && <button className="link" disabled={busy} onClick={() => switchTo('signup')}>Créer un compte</button>}
    {mode !== 'login' && <button className="link" disabled={busy} onClick={() => switchTo('login')}>Se connecter</button>}
    {mode !== 'forgot' && <button className="link" disabled={busy} onClick={() => switchTo('forgot')}>Mot de passe oublié</button>}
  </>;
}
