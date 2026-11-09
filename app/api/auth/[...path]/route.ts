import { auth } from '../../../../lib/auth';

const allowed = new Set([
  'sign-up/email', 'sign-in/email', 'sign-out', 'get-session',
  'email-otp/verify-email', 'email-otp/send-verification-otp',
  'email-otp/request-password-reset', 'email-otp/reset-password',
  'update-user', 'change-password',
]);
type Context = { params: Promise<{ path: string[] }> };

export async function GET(request: Request, context: Context) {
  const path = (await context.params).path.join('/');
  if (path !== 'get-session') return new Response(null, { status: 404 });
  const response = await auth().handler().GET(request as never, context);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export async function POST(request: Request, context: Context) {
  const path = (await context.params).path.join('/');
  if (!allowed.has(path)) return new Response(null, { status: 404 });
  if (!process.env.APP_ORIGIN || request.headers.get('origin') !== process.env.APP_ORIGIN) {
    return new Response(null, { status: 403 });
  }
  const response = await auth().handler().POST(request as never, context);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
