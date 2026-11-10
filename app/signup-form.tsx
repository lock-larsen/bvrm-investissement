'use client';

import { useRef, useState, type FormEvent } from 'react';
import { Formik, Form, Field, ErrorMessage } from 'formik';
import * as Yup from 'yup';
import { ArrowRight, Check, ShieldCheck, Wallet } from 'lucide-react';
import { Button } from '../components/ui/button';
import { countries, identityTypes, maxDocumentSize } from '../lib/onboarding';
import { authRequest } from './account-client';

type Identity = {name:string; email:string; country:string; identity:string; consent:boolean};
type Step = 'identity'|'password'|'code'|'upload'|'done';

export default function SignupForm({ verifiedEmail }: {verifiedEmail?:string}) {
  const [step,setStep]=useState<Step>('identity');
  const [draft,setDraft]=useState<Identity>();
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const file=useRef<File|null>(null);
  const temporaryPassword=useRef('');

  async function upload(values:Identity) {
    const body=new FormData();
    body.set('action','onboarding');
    body.set('name',values.name.trim());
    body.set('country',Object.entries(countries).find(([,value])=>value===values.country)?.[0] ?? '');
    body.set('kind',identityTypes[values.identity] ?? '');
    body.set('consent',String(values.consent));
    if (!file.current) { setError('Sélectionnez à nouveau votre pièce.'); setStep('identity'); return; }
    body.set('file',file.current);
    setStep('upload');
    try {
      const response=await fetch('/api/investisseur/documents',{method:'POST',body,redirect:'error'});
      const result=await response.json().catch(()=>null);
      if (!response.ok || result?.onboardingComplete !== true) {
        const message=result?.error;
        setError(typeof message==='string' ? message : 'La pièce n’a pas pu être déposée. Réessayez.');
        return;
      }
      file.current=null;
      setStep('done');
    } catch { setError('Dépôt indisponible. Réessayez dans un instant.'); }
  }

  async function start(values:Identity) {
    setError('');
    if (!file.current || !file.current.size || file.current.size>maxDocumentSize ||
      !['application/pdf','image/jpeg','image/png'].includes(file.current.type)) {
      setError('Choisissez un fichier PDF, JPEG ou PNG de 4 Mio maximum.'); return;
    }
    setDraft(values);
    if (verifiedEmail) {
      setBusy(true);
      try { await upload(values); } finally { setBusy(false); }
    } else setStep('password');
  }

  async function secure(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || busy) return;
    const values=new FormData(event.currentTarget);
    setBusy(true);setError('');
    try {
      if (step==='password') {
        const password=String(values.get('password') ?? '');
        if (password!==values.get('confirmation')) { setError('Les mots de passe ne correspondent pas.'); return; }
        const result=await authRequest('sign-up/email',{name:draft.name.trim(),email:draft.email.trim(),password});
        if (!result.ok && !['USER_ALREADY_EXISTS','USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL'].includes(result.code)) {
          setError(result.status===429?'Patientez avant de réessayer.':'Impossible de poursuivre. Vérifiez votre adresse et le mot de passe.'); return;
        }
        temporaryPassword.current=password;
        setStep('code');
      } else if (step==='code') {
        const email=draft.email.trim();
        const result=await authRequest('email-otp/verify-email',{email,otp:values.get('otp')});
        if (!result.ok) { setError('Ce code est incorrect ou expiré.'); return; }
        const password=temporaryPassword.current;
        temporaryPassword.current='';
        const login=await authRequest('sign-in/email',{email,password}).catch(()=>null);
        if (!login?.ok) { window.location.assign('/connexion'); return; }
        await upload(draft);
      }
    } catch { setError('Service indisponible. Réessayez dans un instant.'); }
    finally { setBusy(false); }
  }

  async function resend() {
    if (!draft || busy) return;
    setBusy(true);
    try {
      const result=await authRequest('email-otp/send-verification-otp',{email:draft.email.trim(),type:'email-verification'});
      setError(result.status===429?'Patientez avant de demander un autre code.':'Utilisez le dernier code reçu.');
    } catch { setError('Impossible de demander un autre code pour le moment.'); }
    finally { setBusy(false); }
  }

  return <div className="form-layout">
    <div><span className="eyebrow">BIENVENUE CHEZ BVRM INVESTISSEMENT</span><h1>Votre premier pas<br/>vers les marchés.</h1><p>Un compte titres, une région d’opportunités.</p><div className="onboarding-points"><p><ShieldCheck/> Une pièce d’identité valide dès l’ouverture.</p><p><Wallet/> Dépôt initial : 100 000 FCFA minimum.</p><p><Check/> Recharges facultatives dès 10 000 FCFA.</p></div><p className="muted">Justificatif de domicile : 14 jours pour le fournir dans Mes documents. Un rappel doux vous accompagne, notamment au-delà de 500 000 FCFA, sans bloquer votre compte.</p></div>
    <div className="panel form-panel">
      {step==='identity' ? <Formik initialValues={draft ?? {name:'',email:verifiedEmail ?? '',country:'Côte d’Ivoire',identity:'',consent:false}}
        validationSchema={Yup.object({name:Yup.string().trim().min(2).max(120).required('Indiquez votre nom complet.'),email:Yup.string().trim().max(254).email('Adresse e-mail invalide.').required('E-mail requis.'),identity:Yup.string().required('Sélectionnez votre pièce d’identité.'),consent:Yup.boolean().oneOf([true],'Votre accord est nécessaire.')})}
        onSubmit={start}>{()=> <Form>
        <h2>Ouvrir mon compte titres</h2><span className="form-badge">ÉTAPE 1 / 2 · VOTRE IDENTITÉ</span>
        <label>Nom et prénom<Field name="name" placeholder="Votre nom complet"/><ErrorMessage name="name" component="small" className="negative"/></label>
        <label>Adresse e-mail<Field name="email" type="email" placeholder="vous@exemple.com" readOnly={!!verifiedEmail}/><ErrorMessage name="email" component="small" className="negative"/></label>
        <label>Pays de résidence<Field as="select" name="country">{Object.values(countries).map(x=><option key={x}>{x}</option>)}</Field></label>
        <label>Pièce d’identité valide · obligatoire<Field as="select" name="identity"><option value="">Choisir un document</option><option>CNI</option><option>Passeport</option><option>Carte de séjour</option></Field><ErrorMessage name="identity" component="small" className="negative"/></label>
        <label className="file-label">Joindre votre pièce d’identité<input type="file" accept="image/*,application/pdf" required onChange={e=>{file.current=e.target.files?.[0] ?? null;}}/></label>
        <small className="muted">Un selfie de contrôle peut être demandé. N’utilisez pas de document réel dans cette démonstration.</small>
        <label className="checkbox"><Field name="consent" type="checkbox"/> J’accepte les conditions et reconnais le risque de perte en capital.</label><ErrorMessage name="consent" component="small" className="negative"/>
        {error&&<small role="alert" className="negative">{error}</small>}
        <Button type="submit" disabled={busy}>Continuer <ArrowRight size={16}/></Button>
      </Form>}</Formik> : step==='done' ? <>
        <ShieldCheck size={40} className="positive"/><h2>Compte créé.</h2><p>Votre adresse e-mail est confirmée. Votre dossier de démonstration a été déposé et reste en attente de contrôle.</p>
        <Button onClick={()=>window.location.assign('/espace')}>Explorer mon espace <ArrowRight size={16}/></Button>
      </> : step==='upload' ? <>
        <h2>Adresse e-mail confirmée</h2><span className="form-badge">ÉTAPE 2 / 2 · VOTRE COMPTE</span>
        <p role="status">{busy?'Dépôt sécurisé de votre pièce…':error}</p>
        {!busy&&draft&&<Button type="button" onClick={async()=>{setBusy(true);setError('');try{await upload(draft);}finally{setBusy(false);}}}>Réessayer le dépôt <ArrowRight size={16}/></Button>}
        {!busy&&<a className="link" href="/inscription">Sélectionner une autre pièce</a>}
      </> : <>
        <form key={step} onSubmit={secure}>
          <h2>{step==='password'?'Sécuriser mon compte':'Vérifier mon adresse'}</h2><span className="form-badge">ÉTAPE 2 / 2 · VOTRE COMPTE</span>
          {step==='password'? <>
            <label>Mot de passe<input type="password" name="password" minLength={12} maxLength={128} required autoComplete="new-password"/></label>
            <label>Confirmer le mot de passe<input type="password" name="confirmation" minLength={12} maxLength={128} required autoComplete="new-password"/></label>
          </> : <>
            <p>Si un code a été envoyé à {draft?.email}, saisissez-le ci-dessous.</p>
            <label>Code reçu par e-mail<input name="otp" required pattern="[0-9]{6}" maxLength={6} inputMode="numeric" autoComplete="one-time-code"/></label>
          </>}
          {error&&<small role="status" className="negative">{error}</small>}
          <Button type="submit" disabled={busy}>{step==='password'?'Envoyer le code':'Vérifier le code'} <ArrowRight size={16}/></Button>
        </form>
        {step==='code'&&<button type="button" className="link" onClick={resend} disabled={busy}>Renvoyer le code</button>}
        <a className="link" href="/connexion">J’ai déjà un compte</a>
      </>}
    </div>
  </div>;
}
