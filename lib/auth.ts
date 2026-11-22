import 'server-only';
import { createNeonAuth } from '@neon/auth/next/server';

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

  try {
    const { data } = await provider.getSession({
      query: { disableCookieCache: 'true' },
    });
    const user = data?.user;
    return user &&
      typeof user.id === 'string' &&
      typeof user.email === 'string' &&
      user.emailVerified === true
      ? {
        id: user.id,
        email: user.email,
        name: typeof user.name === 'string' ? user.name : '',
        emailVerified: true as const,
      }
      : null;
  } catch {
    return null;
  }
}
