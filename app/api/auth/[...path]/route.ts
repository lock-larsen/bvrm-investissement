import { auth } from '../../../../lib/auth';
import { readBody, sameOrigin } from '../../../../lib/body';
import { registerNewUser } from '../../../../lib/db';
import { accountIdentity, isStrongPassword, type Identity } from '../../../../lib/onboarding';

const isUuid = (value: unknown) =>
  typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);

const allowed = new Set([
  'sign-up/email', 'sign-in/email', 'sign-out', 'get-session',
  'email-otp/verify-email', 'email-otp/send-verification-otp',
  'email-otp/request-password-reset', 'email-otp/reset-password',
  'change-password', 'update-user',
]);
type Context = { params: Promise<{ path: string[] }> };

const throttles = new Map<string, number[]>();
function throttle(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const hits = (throttles.get(key) ?? []).filter((time) => now - time < windowMs);
  if (hits.length >= limit) { throttles.set(key, hits); return false; }
  hits.push(now);
  throttles.set(key, hits);
  if (throttles.size > 5000) {
    for (const [entry, times] of throttles) {
      if (times.every((time) => now - time >= windowMs)) throttles.delete(entry);
    }
  }
  return true;
}

const rateLimited = () => new Response(JSON.stringify({ code: 'RATE_LIMITED' }), {
  status: 429,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' },
});

export async function GET(request: Request, context: Context) {
  const path = (await context.params).path.join('/');
  if (path !== 'get-session') return new Response(null, { status: 404 });
  const provider = auth();
  if (!provider) return new Response(null, { status: 503 });
  const response = await provider.handler().GET(request, context);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export async function POST(request: Request, context: Context) {
  const path = (await context.params).path.join('/');
  if (!allowed.has(path)) return new Response(null, { status: 404 });
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const provider = auth();
  if (!provider) {
    console.error('Auth provider is null - check NEON_AUTH_BASE_URL and NEON_AUTH_COOKIE_SECRET env vars');
    return new Response(JSON.stringify({ error: 'Auth provider not configured' }), { status: 503, headers: { 'Content-Type': 'application/json' } });
  }
  if (!request.headers.get('content-type')?.startsWith('application/json')) return new Response(null, { status: 415 });
  const bytes = await readBody(request, 8192);
  if (!bytes) return new Response(null, { status: 413 });
  const input = await new Response(bytes).json().catch(() => null);
  if (!input || typeof input !== 'object' || Array.isArray(input)) return new Response(null, { status: 400 });
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const sendWindow = 15 * 60000;
  if (path === 'email-otp/send-verification-otp' &&
    ((email !== '' && !throttle(`send:${email}`, 5, sendWindow)) || !throttle(`send-ip:${ip}`, 12, 3600000))) {
    return rateLimited();
  }
  if (path === 'email-otp/verify-email' &&
    ((email !== '' && !throttle(`verify:${email}`, 10, sendWindow)) || !throttle(`verify-ip:${ip}`, 30, 3600000))) {
    return rateLimited();
  }
  if (path === 'email-otp/request-password-reset' && (email === '' || !throttle(`reset:${email}`, 3, sendWindow))) {
    return rateLimited();
  }
  const password = path === 'change-password' ? input.newPassword : input.password;
  if (['sign-up/email', 'change-password', 'email-otp/reset-password'].includes(path) && !isStrongPassword(password)) {
    return new Response(null, { status: 400 });
  }
  if (path === 'change-password' && input.revokeOtherSessions !== true) return new Response(null, { status: 400 });
  if (path === 'email-otp/send-verification-otp' && input.type !== 'email-verification') return new Response(null, { status: 400 });
  const identity = path === 'sign-up/email' ? accountIdentity(input as Record<string, unknown>) : null;
  if (path === 'sign-up/email' && !identity) {
    return new Response(JSON.stringify({ error: 'Vérifiez vos prénoms, nom, téléphone et pays.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' },
    });
  }
  const body = identity
    ? JSON.stringify({
      name: `${identity.firstName} ${identity.lastName}`,
      email: input.email,
      password,
    })
    : bytes;
  const response = await provider.handler().POST(new Request(request.url, {
    method: 'POST', headers: request.headers, body, signal: request.signal,
  }), context);
  response.headers.set('Cache-Control', 'private, no-store');
  if (identity && response.ok) {
    try {
      const data = (await response.clone().json().catch(() => null)) as { user?: { id?: unknown } } | null;
      const userId = data?.user?.id;
      if (typeof userId === 'string' && isUuid(userId)) {
        await registerNewUser(userId, identity);
      } else {
        console.error('[sign-up] identifiant utilisateur absent de la réponse Neon Auth ; l’enregistrement PostgreSQL se fera à la finalisation.');
      }
    } catch (error) {
      console.error('[sign-up] enregistrement PostgreSQL impossible ; récupérable depuis la finalisation de l’espace.', error);
    }
  }
  return response;
}
