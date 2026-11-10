import 'server-only';
import { createNeonAuth } from '@neon/auth/next/server';

export function auth() {
  if (!process.env.NEON_AUTH_BASE_URL || !process.env.NEON_AUTH_COOKIE_SECRET) return null;
  return createNeonAuth({
    baseUrl: process.env.NEON_AUTH_BASE_URL!,
    cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET, sessionDataTtl: 30 },
    logLevel: 'silent',
  });
}

export async function verifiedUser() {
  const session = await auth()?.getSession({ query: { disableCookieCache: 'true' } });
  return session?.data?.user?.emailVerified === true ? session.data.user : null;
}
