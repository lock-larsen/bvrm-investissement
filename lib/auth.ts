import 'server-only';
import { createNeonAuth } from '@neon/auth/next/server';
import { headers } from 'next/headers';

export function auth() {
  if (!process.env.NEON_AUTH_BASE_URL || !process.env.NEON_AUTH_COOKIE_SECRET) return null;
  return createNeonAuth({
    baseUrl: process.env.NEON_AUTH_BASE_URL,
    cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET, sessionDataTtl: 30 },
    logLevel: 'silent',
  });
}

export async function verifiedUser() {
  const provider = auth();
  if (!provider) return null;

  const requestHeaders = await headers();
  const authHeaders = new Headers();
  const cookie = requestHeaders.get('cookie');
  const origin = requestHeaders.get('origin');
  const referer = requestHeaders.get('referer');
  if (cookie) authHeaders.set('cookie', cookie);
  if (origin) authHeaders.set('origin', origin);
  if (referer) authHeaders.set('referer', referer);

  const response = await provider.handler().GET(
    new Request('http://localhost/api/auth/get-session', { headers: authHeaders }),
    { params: Promise.resolve({ path: ['get-session'] }) },
  );
  if (!response.ok) return null;

  const payload = (await response.json()) as {
    user?: { id?: unknown; email?: unknown; emailVerified?: unknown } | null;
  } | null;
  const user = payload?.user;
  return user &&
    typeof user.id === 'string' &&
    typeof user.email === 'string' &&
    user.emailVerified === true
    ? { id: user.id, email: user.email, emailVerified: true as const }
    : null;
}
