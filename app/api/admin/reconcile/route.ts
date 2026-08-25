import { reconcileStrandedBookings, expireStaleSessions } from "../../../lib/reconcile";

export const dynamic = "force-dynamic";

import { getEnv } from "../../../lib/env";

async function getToken(): Promise<string | null> {
  const env = await getEnv();
  return env.RECONCILE_TOKEN ?? null;
}

/**
 * Manual / external-cron trigger for the reconciliation sweep.
 *
 * Exists alongside the Worker `scheduled` handler so recovery still runs if
 * cron triggers are unavailable on the hosting platform. Point any external
 * scheduler at this every 60s with the bearer token.
 */
export async function POST(request: Request) {
  const token = await getToken();
  if (!token) {
    return Response.json({ error: "Reconciliation not configured." }, { status: 503 });
  }

  const auth = request.headers.get("authorization") ?? "";
  if (auth !== `Bearer ${token}`) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const [outcome, expired] = await Promise.all([
    reconcileStrandedBookings(),
    expireStaleSessions().catch(() => 0),
  ]);

  return Response.json({ ...outcome, expiredSessions: expired });
}
