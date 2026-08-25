/**
 * HMAC-SHA256 webhook signature verification, constant-time.
 *
 * LiteAPI's published webhook docs are not currently reachable, so the exact
 * header name is unconfirmed. We accept the common variants rather than
 * guessing one and silently rejecting every delivery. Confirm against a real
 * delivery and then narrow HEADER_CANDIDATES to the single correct value.
 */

const HEADER_CANDIDATES = [
  "x-liteapi-signature",
  "x-nuitee-signature",
  "x-webhook-signature",
  "x-signature",
  "signature",
];

function hexToBytes(hex: string): Uint8Array | null {
  const clean = hex.trim().replace(/^sha256=/i, "");
  if (!/^[0-9a-f]+$/i.test(clean) || clean.length % 2 !== 0) return null;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/** Length-independent constant-time compare. */
function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export function extractSignature(headers: Headers): string | null {
  for (const name of HEADER_CANDIDATES) {
    const value = headers.get(name);
    if (value) return value;
  }
  return null;
}

export async function verifyHmacSignature(
  rawBody: string,
  signature: string,
  secret: string
): Promise<boolean> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const computed = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody))
  );

  // Try hex first, then base64 — vendors differ.
  const asHex = hexToBytes(signature);
  if (asHex && timingSafeEqual(computed, asHex)) return true;

  try {
    const b64 = signature.trim().replace(/^sha256=/i, "");
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if (timingSafeEqual(computed, bytes)) return true;
  } catch {
    /* not base64 */
  }

  return false;
}
