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

export function sameOrigin(request: Request) {
  // Compare with the public request host. APP_ORIGIN is configuration for links
  // and auth callbacks; using it here makes a stale/local value reject every
  // browser request with a 403 in production.
  const origin = request.headers.get('origin');
  const referer = request.headers.get('referer');
  const requestOrigin = new URL(request.url).origin;

  // If origin header is missing, the request is implicitly same-origin
  if (!origin) return true;

  // Check origin
  if (origin === requestOrigin) return true;

  // Also check referer as fallback (some browsers/proxies handle this differently)
  if (referer) {
    try {
      const refererOrigin = new URL(referer).origin;
      if (refererOrigin === requestOrigin) return true;
    } catch {
      // Invalid referer URL, ignore
    }
  }

  return false;
}
