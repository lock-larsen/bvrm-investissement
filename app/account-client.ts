'use client';

export async function authRequest(path: string, body: Record<string, unknown>) {
  const response = await fetch('/api/auth/' + path, {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body), cache:'no-store',
  });
  const payload = await response.json().catch(() => ({}));
  return {ok:response.ok, code:typeof payload?.code==='string' ? payload.code : '', status:response.status};
}
