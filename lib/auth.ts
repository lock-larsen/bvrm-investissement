import 'server-only';
import { createNeonAuth } from '@neon/auth/next/server';

export function auth() {
  return createNeonAuth({
    baseUrl: process.env.NEON_AUTH_BASE_URL!,
    cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET!, sessionDataTtl: 0 },
    logLevel: 'silent',
  });
}

export async function verifiedUser() {
  const { data } = await auth().getSession({ query: { disableCookieCache: true } });
  return data?.user?.emailVerified ? data.user : null;
}
