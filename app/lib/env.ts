/**
 * Unified env accessor.
 * On Vercel/Node.js reads process.env.
 * The cloudflare:workers import is intentionally absent — Next.js/webpack
 * cannot handle that scheme. Cloudflare-specific bindings are only used
 * when the Workers runtime is active, which Vercel is not.
 */

type KnownEnv = {
  LITEAPI_KEY?: string;
  LITEAPI_WEBHOOK_SECRET?: string;
  RECONCILE_TOKEN?: string;
};

export async function getEnv(): Promise<KnownEnv> {
  if (typeof process !== "undefined" && process.env) {
    return process.env as unknown as KnownEnv;
  }
  return {};
}
