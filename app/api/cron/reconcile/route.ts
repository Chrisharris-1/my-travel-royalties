import { reconcileStrandedBookings, expireStaleSessions } from "../../../lib/reconcile";

export const dynamic = "force-dynamic";

/**
 * Vercel Cron target. Configure in vercel.json:
 *   { "crons": [{ "path": "/api/cron/reconcile", "schedule": "* * * * *" }] }
 *
 * Hobby plan: once per day. Pro: every minute.
 * For Hobby, use POST /api/admin/reconcile with an external scheduler instead.
 */
export async function GET(request: Request) {
  // Vercel automatically sends a header for cron invocations.
  const isCron = request.headers.get("x-vercel-cron") === "1";
  const token = process.env.RECONCILE_TOKEN;

  if (!isCron) {
    // Manual trigger requires the bearer token.
    const auth = request.headers.get("authorization") ?? "";
    if (!token || auth !== `Bearer ${token}`) {
      return Response.json({ error: "Unauthorized." }, { status: 401 });
    }
  }

  const [outcome, expired] = await Promise.all([
    reconcileStrandedBookings(),
    expireStaleSessions().catch(() => 0),
  ]);

  return Response.json({ ...outcome, expiredSessions: expired });
}
