/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

interface ScheduledController {
  scheduledTime: number;
  cron: string;
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/_vinext/image") {
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      return handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
          return result.response();
        },
      }, allowedWidths);
    }

    return handler.fetch(request, env, ctx);
  },

  /**
   * Reconciliation sweep.
   *
   * Recovers bookings where the card was charged but /flights/bookings never
   * completed — typically the customer closing the tab mid-confirmation.
   * A LiteAPI webhook cannot cover this case (no booking exists, so no booking
   * event fires) and we cannot subscribe to LiteAPI's Stripe account, so this
   * sweep is the only safety net for captured-but-unbooked payments.
   *
   * Configure a cron trigger of `* * * * *` on the hosting platform. If cron
   * triggers are unavailable, POST /api/admin/reconcile with the bearer token
   * from an external scheduler instead.
   */
  async scheduled(
    _controller: ScheduledController,
    _env: Env,
    ctx: ExecutionContext
  ): Promise<void> {
    ctx.waitUntil(
      (async () => {
        try {
          const { reconcileStrandedBookings, expireStaleSessions } = await import(
            "../app/lib/reconcile"
          );
          await reconcileStrandedBookings();
          await expireStaleSessions();
        } catch (error) {
          console.error("[scheduled] reconciliation failed", error);
        }
      })()
    );
  },
};

export default worker;
