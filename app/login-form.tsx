'use client';

import { useState, type FormEvent } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { Button } from '../components/ui/button';
import { authRequest } from './account-client';

const labels = {login:'Se connecter',verify:'Vérifier mon e-mail',forgot:'Recevoir un code',reset:'Réinitialiser le mot de passe'};
type Mode = keyof typeof labels;

export default function LoginForm() {
  const [mode,setMode] = useState<Mode>('login');
  const [email,setEmail] = useState('');
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);
  function change(next:Mode, info='') { setMode(next); setMessage(info); }
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values=new FormData(event.currentTarget);
    const address=email.trim();
    const password=String(values.get('password') ?? '');
    const otp=String(values.get('otp') ?? '');
    setBusy(true); setMessage('');
    try {
      if (mode==='login') {
        const result=await authRequest('sign-in/email',{email:address,password});
        if (result.ok) { window.location.assign('/espace'); return; }
        if (result.code==='EMAIL_NOT_VERIFIED') change('verify','Confirmez votre adresse avec le code reçu.');
        else setMessage('Connexion impossible. Vérifiez vos identifiants.');
      } else if (mode==='verify') {
        const result=await authRequest('email-otp/verify-email',{email:address,otp});
        if (!result.ok) { setMessage('Code incorrect ou expiré.'); return; }
        change('login','Adresse confirmée. Connectez-vous pour poursuivre.');
      } else if (mode==='forgot') {
        const result=await authRequest('email-otp/request-password-reset',{email:address});
        if (!result.ok && result.code!=='USER_NOT_FOUND') throw Error();
        change('reset','Si un compte correspond à cette adresse, un code a été envoyé.');
      } else {
        const result=await authRequest('email-otp/reset-password',{email:address,otp,password});
        if (!result.ok) { setMessage('Réinitialisation impossible. Vérifiez le code ou demandez-en un nouveau.'); return; }
        change('login','Mot de passe réinitialisé. Reconnectez-vous.');
      }
    } catch { setMessage('Service temporairement indisponible. Réessayez dans un instant.'); }
    finally { setBusy(false); }
  }
  async function resend() {
    setBusy(true);
    try {
      const result=await authRequest('email-otp/send-verification-otp',{email:email.trim(),type:'email-verification'});
      setMessage(result.status===429 ? 'Patientez avant de demander un nouveau code.' : 'Si un nouveau code a été envoyé, utilisez le dernier reçu.');
    } catch { setMessage('Impossible de demander un code pour le moment.'); }
    finally { setBusy(false); }
  }
  return <div className="form-layout">
    <div><span className="eyebrow">BIENVENUE CHEZ BVRM INVESTISSEMENT</span><h1>Retrouvez votre<br/>espace investisseur.</h1>
      <p>Un compte titres, une région d’opportunités.</p><div className="onboarding-points"><p><ShieldCheck/> Accès réservé à votre compte vérifié.</p></div>
    </div>
    <div className="panel form-panel">
      <form key={mode} onSubmit={submit}>
        <h2>{mode==='login'?'Connexion':labels[mode]}</h2>
        <label>Adresse e-mail<input type="email" required maxLength={254} autoComplete="email" placeholder="vous@exemple.com" value={email} onChange={e=>setEmail(e.target.value)}/></label>
        {(mode==='verify'||mode==='reset')&&<label>Code reçu par e-mail<input name="otp" required pattern="[0-9]{6}" inputMode="numeric" autoComplete="one-time-code" maxLength={6}/></label>}
        {(mode==='login'||mode==='reset')&&<label>{mode==='reset'?'Nouveau mot de passe':'Mot de passe'}<input type="password" name="password" required minLength={mode==='reset'?12:undefined} maxLength={128} autoComplete={mode==='reset'?'new-password':'current-password'}/></label>}
        {message&&<p className="muted" role="status">{message}</p>}
        <Button type="submit" disabled={busy}>{busy?'Patientez…':labels[mode]} <ArrowRight size={16}/></Button>
      </form>
      {mode==='verify'&&<button type="button" className="link" disabled={busy||!email} onClick={resend}>Renvoyer le code</button>}
      {(mode==='login'||mode==='reset')&&<button type="button" className="link" disabled={busy} onClick={()=>change('forgot')}>{mode==='reset'?'Demander un autre code':'Mot de passe oublié'}</button>}
      {mode!=='login'&&<button type="button" className="link" disabled={busy} onClick={()=>change('login')}>Revenir à la connexion</button>}
      <a className="link" href="/inscription">Ouvrir un compte</a>
    </div>
  </div>;
}
