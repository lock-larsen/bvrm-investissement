'use client';

export async function authRequest(path: string, body: Record<string, unknown>) {
  const response = await fetch('/api/auth/' + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Origin': window.location.origin
    },
    body: JSON.stringify(body),
    cache: 'no-store',
    credentials: 'same-origin',
  });
  const payload = await response.json().catch(() => ({}));
  return { ok: response.ok, code: typeof payload?.code === 'string' ? payload.code : '', status: response.status };
}

export async function authSession() {
  const response = await fetch('/api/auth/get-session', {
    method: 'GET',
    cache: 'no-store',
    credentials: 'same-origin',
  });
  const payload = await response.json().catch(() => null);
  const data = payload?.data ?? payload;
  return {
    ok: response.ok,
    user: data?.user ?? null,
    emailVerified: data?.user?.emailVerified === true,
  };
}
