export async function readBody(request: Request, limit: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const length = request.headers.get('content-length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > limit)) return null;
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        const body = new Uint8Array(size);
        let offset = 0;
        for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
        return body;
      }
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
}

export function publicOrigin(request: Request) {
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const origin = new URL(request.url).origin;
  const host = forwardedHost ?? request.headers.get('host');
  if (!host) return origin;
  const proto = forwardedProto ?? new URL(request.url).protocol.replace(':', '');
  return `${proto}://${host}`;
}

function hasHostHeader(request: Request) {
  return !!(request.headers.get('x-forwarded-host') ?? request.headers.get('host'));
}

export function sameOrigin(request: Request) {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return false;
  const requestOrigin = publicOrigin(request).toLowerCase();
  const origin = request.headers.get('origin');
  if (origin) return origin.trim().toLowerCase() === requestOrigin;
  const referer = request.headers.get('referer');
  if (referer) {
    try {
      const refererOrigin = new URL(referer).origin;
      if (refererOrigin.toLowerCase() === requestOrigin) return true;
      if (hasHostHeader(request)) return false;
    } catch {
      if (hasHostHeader(request)) return false;
    }
  }
  return true;
}
