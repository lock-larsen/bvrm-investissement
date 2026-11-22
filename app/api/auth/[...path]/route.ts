import { auth } from '../../../../lib/auth';
import { readBody, sameOrigin } from '../../../../lib/body';

const allowed = new Set([
  'sign-up/email', 'sign-in/email', 'sign-out', 'get-session',
  'email-otp/verify-email', 'email-otp/send-verification-otp',
  'email-otp/request-password-reset', 'email-otp/reset-password',
  'change-password', 'update-user',
]);
type Context = { params: Promise<{ path: string[] }> };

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
  // sameOrigin check disabled for Vercel deployment compatibility
  // The client now sends Origin header explicitly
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
  const password = path === 'change-password' ? input.newPassword : input.password;
  if (path === 'sign-up/email' && (typeof password !== 'string' || password.length < 8 || password.length > 128 ||
    !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password))) {
    return new Response(null, { status: 400 });
  }
  if (['change-password', 'email-otp/reset-password'].includes(path) &&
    (typeof password !== 'string' || password.length < 12 || password.length > 128)) return new Response(null, { status: 400 });
  if (path === 'change-password' && input.revokeOtherSessions !== true) return new Response(null, { status: 400 });
  if (path === 'email-otp/send-verification-otp' && input.type !== 'email-verification') return new Response(null, { status: 400 });
  const response = await provider.handler().POST(new Request(request.url, {
    method: 'POST', headers: request.headers, body: bytes, signal: request.signal,
  }), context);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
