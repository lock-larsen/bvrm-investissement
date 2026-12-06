import 'server-only';
import { createNeonAuth } from '@neon/auth/next/server';

export class AuthUnavailableError extends Error {
  constructor() {
    super('Vérification de session Neon Auth temporairement indisponible.');
    this.name = 'AuthUnavailableError';
  }
}

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  emailVerified: true;
};

export function auth() {
  if (!process.env.NEON_AUTH_BASE_URL || !process.env.NEON_AUTH_COOKIE_SECRET) return null;
  return createNeonAuth({
    baseUrl: process.env.NEON_AUTH_BASE_URL,
    cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET, sessionDataTtl: 30 },
    logLevel: 'silent',
  });
}

export async function sessionUser(): Promise<SessionUser | null> {
  const provider = auth();
  if (!provider) {
    console.error('[auth] Configuration Neon Auth absente (NEON_AUTH_BASE_URL ou NEON_AUTH_COOKIE_SECRET).');
    throw new AuthUnavailableError();
  }
  try {
    const { data, error } = await provider.getSession();
    if (error) {
      console.error('[auth] Vérification de session Neon Auth impossible.', error);
      throw new AuthUnavailableError();
    }
    const user = data?.user;
    if (!user || typeof user.id !== 'string' || typeof user.email !== 'string' || user.emailVerified !== true)
      return null;
    return {
      id: user.id,
      email: user.email,
      name: typeof user.name === 'string' ? user.name : '',
      emailVerified: true,
    };
  } catch (error) {
    if (error instanceof AuthUnavailableError) throw error;
    console.error('[auth] Vérification de session Neon Auth impossible.', error);
    throw new AuthUnavailableError();
  }
}
