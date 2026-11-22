import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

// Use only against Next.js on port 3028 with the Neon integration branch.
const base = 'http://localhost:3028';
const statePath = '.env.smoke.json';
const password = () => randomBytes(24).toString('base64url');
const pdf = () => new File(['%PDF-1.4\n% Fixture de test BVRM\n%%EOF\n'], 'fixture.pdf', {type:'application/pdf'});
const auth = '/api/auth/';
const investor = '/api/investisseur';
const assertStatus = (response, expected, label) => assert.equal(response.status, expected, label);
const read = r => r.json().catch(()=>({}));
const save = state => writeFileSync(statePath, JSON.stringify(state));
const load = () => JSON.parse(readFileSync(statePath,'utf8'));

async function request(path, {body, jar, origin=base}={}) {
  const headers={};
  if (jar && Object.keys(jar).length) headers.cookie=Object.entries(jar).map(([k,v])=>k+'='+v).join('; ');
  if (body) {
    headers.origin=origin;
    if (!(body instanceof FormData)) { headers['content-type']='application/json'; body=JSON.stringify(body); }
  }
  const r=await fetch(base+path,{headers,body,method:body?'POST':'GET',redirect:'manual',signal:AbortSignal.timeout(25000)});
  if (jar) for (const cookie of r.headers.getSetCookie()) {
    const [pair]=cookie.split(';');
    const pos=pair.indexOf('=');
    if (pos<0) continue;
    if (/;\s*Max-Age=0\b/i.test(cookie) || !pair.slice(pos+1)) delete jar[pair.slice(0,pos)];
    else jar[pair.slice(0,pos)]=pair.slice(pos+1);
  }
  return r;
}

const signIn = (email,password,jar) => request(auth+'sign-in/email',{body:{email,password},jar});
const submit = (jar,body) => request(investor,{jar,body});
const profile = jar => request(investor,{jar});
const phase=process.argv[2];

if (phase==='register') {
  const html=await (await request('/inscription')).text();
  assert.match(html,/class="form-layout"/);
  assert.match(html,/class="panel form-panel"/);
  let previous=-1;
  for(const label of ['Nom et prénom','Adresse e-mail','Pays de résidence','Pièce d’identité valide','Joindre votre pièce d’identité','J’accepte les conditions']) {
    const position=html.indexOf(label,previous+1);
    assert.ok(position>previous,`Champ absent ou déplacé : ${label}`);
    previous=position;
  }
  const page=await request('/espace');
  assertStatus(page,307,'Anonymous page');
  assert.match(page.headers.get('location'),/\/connexion$/);
  assertStatus(await profile({}),401,'Anonymous portfolio');
  assertStatus(await request(investor+'/documents',{body:new FormData()}),401,'Anonymous upload');
  assertStatus(await request(investor+'/releve'),401,'Anonymous statement');
  assertStatus(await request(auth+'sign-up/email',{body:{},origin:'https://example.invalid'}),403,'Cross-origin signup');
  // Use a mailbox you control for positive OTP checks. The default is for negative checks only.
  const state={email:process.env.NEON_SMOKE_EMAIL ?? `bvrm-smoke-${randomUUID()}@example.invalid`,password:password()};
  save(state);
  const signup=await request(auth+'sign-up/email',{body:{name:'Compte de test BVRM',email:state.email,password:state.password}});
  assert.ok(signup.ok,`Synthetic signup: ${signup.status} ${(await read(signup)).code ?? ''}`);
  const rejected=await signIn(state.email,state.password,{});
  assert.ok(!rejected.ok,'Unverified account logged in');
  assert.equal((await read(rejected)).code,'EMAIL_NOT_VERIFIED');
  console.log(JSON.stringify({email:state.email,checks:['formulaire original','routes privées et origine','connexion refusée avant OTP']}));
} else if (phase==='verify') {
  const otp=process.env.NEON_SMOKE_OTP;
  assert.match(otp??'',/^\d{6}$/);
  const state=load();
  const body={email:state.email,otp};
  const invalid=await request(auth+'email-otp/verify-email',{body:{...body,otp:otp==='000000'?'111111':'000000'}});
  assert.ok(!invalid.ok,'Incorrect OTP accepted');
  assertStatus(await request(auth+'email-otp/verify-email',{body}),200,'Valid OTP');
  const replay=await request(auth+'email-otp/verify-email',{body});
  assert.ok(!replay.ok,'Consumed OTP replay accepted');
  state.jar={};
  assertStatus(await signIn(state.email,state.password,state.jar),200,'Verified sign in');
  const pending=await request('/espace',{jar:state.jar});
  assertStatus(pending,200,'Espace accessible avant depot');
  const espace=await read(await profile(state.jar));
  assert.equal(espace.documents.length,0,'Espace charge avant depot');
  const png=fix=>new File([new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]), fix||'%PNGFIX'], 'fixture.png', {type:'image/png'});
  const form=new FormData();
  form.set('action','onboarding');
  form.set('firstName','Compte');
  form.set('lastName','BVRM');
  form.set('phone','+2250102030405');
  form.set('country','CI');
  form.set('kind','identity-card');
  form.set('frontFile',pdf(),'fixture.pdf');
  assertStatus(await request(investor+'/documents',{body:form,jar:state.jar}),400,'PDF refuse pour onboarding');
  form.set('frontFile',png(),'fixture.png');
  form.set('backFile',pdf(),'verso.pdf');
  assertStatus(await request(investor+'/documents',{body:form,jar:state.jar}),400,'Verso PDF refuse');
  form.set('backFile',png(),'verso.png');
  assertStatus(await request(investor+'/documents',{body:form,jar:state.jar}),201,'Private identity document and onboarding');
  assertStatus(await request(investor+'/documents',{body:form,jar:state.jar}),200,'Onboarding retry');
  assertStatus(await request('/espace',{jar:state.jar}),200,'Completed account page');
  const account=await read(await profile(state.jar));
  assert.equal(account.email,state.email);
  assert.equal(account.profile.country,'CI');
  assert.ok(account.profile.onboarding_completed_at,'Onboarding complete flag');
  assert.equal(account.documents.length,2);
  assert.equal(account.kyc.status,'submitted');
  save(state);
  console.log('OTP erroné/valide/rejoué, reprise, fichier invalide et dépôt privé vérifiés.');
} else if (phase==='activity') {
  const state=load(), jar=state.jar;
  assertStatus(await submit(jar,{action:'profile',name:'Profil modifié',phone:'+2250102030405',country:'SN'}),200,'Profile update');
  const account=await read(await profile(jar));
  assert.equal(account.profile.full_name,'Profil modifié');
  assert.equal(account.profile.country,'SN');
  const order={action:'order',code:'SNTS',side:'buy',orderType:'market',quantity:2,requestId:randomUUID()};
  const first=await read(await submit(jar,order)), replay=await read(await submit(jar,order));
  assert.ok(first.id); assert.equal(first.id,replay.id);
  assert.equal(Number(first.fee),104);
  const afterBuy=await read(await profile(jar));
  assert.equal(Number(afterBuy.wallet.available),91896);
  const limit=await read(await submit(jar,{...order,quantity:1,orderType:'limit',limit:3900,requestId:randomUUID()}));
  assert.equal(limit.status,'pending');
  const reserved=await read(await profile(jar));
  assert.equal(Number(reserved.wallet.reserved),3950.70);
  assertStatus(await submit(jar,{action:'cancel',id:limit.id}),200,'Cancel pending order');
  const released=await read(await profile(jar));
  assert.equal(Number(released.wallet.available),91896); assert.equal(Number(released.wallet.reserved),0);
  const deposit={action:'operation',kind:'deposit',channel:'mobile_money'};
  assertStatus(await submit(jar,{...deposit,amount:10000}),409,'Initial minimum');
  assertStatus(await submit(jar,{...deposit,amount:100000}),200,'Initial simulated deposit');
  assertStatus(await submit(jar,{...deposit,amount:10000}),200,'Simulated top-up');
  assertStatus(await submit(jar,{action:'operation',kind:'withdrawal',amount:100000,channel:'bank'}),409,'Withdrawal above available');
  assertStatus(await submit(jar,{action:'operation',kind:'withdrawal',amount:2000,channel:'bank'}),200,'Simulated withdrawal');
  assertStatus(await submit(jar,{action:'operation',kind:'certificate'}),200,'Certificate request');
  assertStatus(await submit(jar,{action:'support',message:'Message de test BVRM, sans destinataire externe.'}),200,'Support request');
  const statement=await request(investor+'/releve',{jar});
  assertStatus(statement,200,'Statement via Neon Function');
  assert.match(await statement.text(),/SNTS;Achat;2;8000.00;104.00;Exécuté/);
  console.log('Profil, idempotence, réservation/annulation, opérations et relevé vérifiés.');
} else if (phase==='password') {
  const state=load(), second={};
  assertStatus(await signIn(state.email,state.password,second),200,'Second session');
  const newPassword=password();
  assertStatus(await request(auth+'change-password',{jar:state.jar,body:{currentPassword:state.password,newPassword,revokeOtherSessions:true}}),200,'Password change');
  assertStatus(await profile(second),401,'Second session revoked');
  assertStatus(await profile(state.jar),200,'Current session survives change');
  state.password=newPassword;
  save(state);
  assertStatus(await request(auth+'email-otp/request-password-reset',{body:{email:state.email}}),200,'Reset OTP request');
  console.log('Changement de mot de passe, révocation de la deuxième session et demande de code vérifiés.');
} else if (phase==='reset') {
  const otp=process.env.NEON_SMOKE_OTP;
  assert.match(otp??'',/^\d{6}$/);
  const state=load(), newPassword=password();
  const body={email:state.email,otp,password:newPassword};
  assertStatus(await request(auth+'email-otp/reset-password',{body}),200,'Password reset OTP');
  assertStatus(await profile(state.jar),401,'Password reset revoked existing session');
  const fresh={};
  assertStatus(await signIn(state.email,newPassword,fresh),200,'Sign in after reset');
  assertStatus(await request(auth+'sign-out',{jar:fresh,body:{}}),200,'Sign out');
  assertStatus(await profile(fresh),401,'Signed-out API');
  console.log('Réinitialisation, invalidation de session et déconnexion vérifiées.');
} else throw new Error('Phases : register, verify, activity, password, reset.');
