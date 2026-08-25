import { eq } from "drizzle-orm";
import { getDb } from "../../../../db";
import { bookings } from "../../../../db/schema";
import { extractSignature, verifyHmacSignature } from "../../../lib/verifySignature";

export const dynamic = "force-dynamic";

import { getEnv } from "../../../lib/env";

async function getSecret(): Promise<string | null> {
  const env = await getEnv();
  return env.LITEAPI_WEBHOOK_SECRET ?? null;
}

/**
 * Receives LiteAPI booking lifecycle events (new / cancelled reservations)
 * and keeps the local `bookings` table in sync.
 *
 * Scope note: this canNOT recover a payment that was captured before any
 * booking existed — no booking means no booking event. That case is handled
 * by the scheduled sweep in app/lib/reconcile.ts.
 */
export async function POST(request: Request) {
  const raw = await request.text();

  const secret = await getSecret();
  if (!secret) {
    // Fail closed. An unauthenticated endpoint that mutates booking status is
    // worse than a webhook that does not run.
    console.error("[webhook] LITEAPI_WEBHOOK_SECRET is not set — rejecting.");
    return Response.json({ error: "Webhook not configured." }, { status: 503 });
  }

  const signature = extractSignature(request.headers);
  if (!signature) {
    console.warn("[webhook] no signature header found", {
      headers: [...request.headers.keys()],
    });
    return Response.json({ error: "Missing signature." }, { status: 401 });
  }

  if (!(await verifyHmacSignature(raw, signature, secret))) {
    console.warn("[webhook] signature verification failed");
    return Response.json({ error: "Invalid signature." }, { status: 401 });
  }

  let event: Record<string, unknown>;
  try {
    event = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  }

  // Tolerant field extraction — the exact envelope is unconfirmed.
  const data = (event.data ?? event.payload ?? event) as Record<string, unknown>;
  const eventType = String(
    event.event ?? event.type ?? event.triggerEvent ?? "unknown"
  ).toLowerCase();
  const bookingId = String(data.bookingId ?? data.booking_id ?? data.id ?? "");
  const status = data.status ? String(data.status) : null;

  console.info("[webhook] received", { eventType, bookingId, status });

  if (!bookingId) {
    // Acknowledge anyway: a 5xx makes LiteAPI retry a payload we can't use.
    return Response.json({ received: true, note: "no booking id" });
  }

  try {
    const db = getDb();
    const nextStatus =
      status ??
      (eventType.includes("cancel")
        ? "CANCELLED"
        : eventType.includes("confirm")
          ? "CONFIRMED"
          : null);

    if (nextStatus) {
      await db
        .update(bookings)
        .set({ status: nextStatus })
        .where(eq(bookings.bookingId, bookingId));
    }
  } catch (error) {
    console.error("[webhook] failed to apply update", error);
    // 500 so LiteAPI retries — this one is our fault, not the payload's.
    return Response.json({ error: "Update failed." }, { status: 500 });
  }

  return Response.json({ received: true });
}
