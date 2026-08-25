#!/usr/bin/env node
/**
 * End-to-end sandbox test for the LiteAPI flight booking flow.
 *
 *   LITEAPI_KEY=sand_xxx node scripts/sandbox-test.mjs
 *
 * Runs search -> verify -> prebook, serves the real LiteAPI payment form on
 * localhost, then completes the booking when payment succeeds and prints the
 * PNR. No dependencies; Node 22+ only.
 *
 * REFUSES to run with a production key. This flow charges cards.
 */

import http from "node:http";
import { styleText } from "node:util";

const BASE = "https://api.liteapi.travel/v3.0";
const PORT = Number(process.env.PORT ?? 8788);
const KEY = process.env.LITEAPI_KEY ?? "";

const ok = (s) => styleText("green", s);
const bad = (s) => styleText("red", s);
const dim = (s) => styleText("gray", s);
const bold = (s) => styleText("bold", s);

if (!KEY) {
  console.error(bad("LITEAPI_KEY is not set."));
  console.error("  LITEAPI_KEY=sand_xxx node scripts/sandbox-test.mjs");
  process.exit(1);
}

if (!KEY.startsWith("sand")) {
  console.error(bad("\n  REFUSING TO RUN: that is not a sandbox key.\n"));
  console.error("  This script completes a real booking and charges a real card.");
  console.error("  Use your sandbox key (sand_...) instead.\n");
  process.exit(1);
}

// Search far enough out that inventory is reliably available.
const DEPART = new Date(Date.now() + 60 * 86400_000).toISOString().slice(0, 10);
const ORIGIN = process.env.ORIGIN ?? "JFK";
const DEST = process.env.DEST ?? "LHR";

async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      "X-API-Key": KEY,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text.slice(0, 400) };
  }

  if (!res.ok) {
    const err = new Error(`${res.status} ${path}`);
    err.status = res.status;
    err.payload = json;
    throw err;
  }
  return json;
}

const unwrap = (r) => (Array.isArray(r?.data) ? r.data[0] : r?.data);

const state = {};

async function step1_search() {
  console.log(bold(`\n[1/5] Searching ${ORIGIN} -> ${DEST} on ${DEPART}…`));

  const r = await api("/flights/rates", {
    method: "POST",
    body: {
      legs: [
        { origin: ORIGIN, destination: DEST, date: DEPART, direction: "OUTBOUND" },
      ],
      adults: 1,
      currency: "USD",
      filters: { maxStops: 0, showCheapestOfferOnly: true },
      sort: { sortBy: "price", sortOrder: "asc" },
    },
  });

  const journeys = r.data?.[0]?.journeys ?? [];
  if (!journeys.length) throw new Error("No journeys returned. Try other dates or airports.");

  const j = journeys[0];
  state.offerId = j.cheapestOffer.offerId;
  const seg = j.segments[0];

  console.log(
    ok("      ") +
      `${journeys.length} results · cheapest $${j.cheapestOffer.pricing.display.total} ` +
      `on ${seg.carrier.marketingName} ${seg.carrier.marketingCode}${seg.flight.marketingNumber}`
  );
}

async function step2_verify() {
  console.log(bold("\n[2/5] Verifying the offer (re-pricing with the airline)…"));

  const r = await api("/flights/verify", {
    method: "POST",
    body: { offerId: state.offerId },
  });

  const entry = unwrap(r);
  const total = entry.journey.pricing.display.total;
  state.total = total;
  state.currency = entry.journey.pricing.display.currency;

  console.log(ok("      ") + `Verified at $${total} ${state.currency}`);

  if (entry.changes?.priceChanged) {
    const oldT = entry.changes.pricing.old.display.total;
    console.log(
      styleText("yellow", "      PRICE CHANGED ") +
        `$${oldT} -> $${total}  ${dim("(this is why /verify exists)")}`
    );
    (entry.changes.messages ?? []).forEach((m) => console.log(dim(`        ${m}`)));
  }
  if (entry.journey.terms?.summary) {
    entry.journey.terms.summary.slice(0, 2).forEach((t) =>
      console.log(dim(`      ${t.message}`))
    );
  }
}

async function step3_prebook() {
  console.log(bold("\n[3/5] Prebooking (reserves inventory + creates payment intent)…"));

  const r = await api("/flights/prebooks", {
    method: "POST",
    body: {
      offerId: state.offerId,
      usePaymentSdk: true,
      contact: {
        firstName: "Test",
        lastName: "Traveller",
        email: "sandbox@mytravelroyalties.com",
        phoneCountryCode: "1",
        phoneNumber: "2125550147",
      },
      passengers: [
        {
          passengerType: 0,
          firstName: "Test",
          lastName: "Traveller",
          birthday: "1985-04-12",
          gender: "M",
          nationality: "US",
          documentType: "passport",
          documentNumber: "X12345678",
          documentExpiry: "2032-01-01",
          documentIssueCountry: "US",
        },
      ],
    },
  });

  const d = unwrap(r);
  state.prebookId = d.prebookId;
  state.transactionId = d.transactionId;
  state.secretKey = d.secretKey;

  if (!state.secretKey) {
    throw new Error(`No secretKey returned. Payload: ${JSON.stringify(d).slice(0, 300)}`);
  }

  console.log(ok("      ") + `prebookId    ${state.prebookId}`);
  console.log(ok("      ") + `transactionId ${state.transactionId}`);
  console.log(dim(`      secretKey     ${state.secretKey.slice(0, 22)}…`));
}

async function step5_book() {
  console.log(bold("\n[5/5] Completing the booking…"));

  const r = await api("/flights/bookings", {
    method: "POST",
    body: {
      prebookId: state.prebookId,
      payment: { method: "TRANSACTION_ID", transactionId: state.transactionId },
    },
  });

  const d = unwrap(r);
  const pnr = d.airlinePnr ?? d.bookingReference ?? "(none returned)";

  console.log("");
  console.log(ok("  ┌──────────────────────────────────────────────┐"));
  console.log(ok("  │  BOOKING CONFIRMED                           │"));
  console.log(ok("  └──────────────────────────────────────────────┘"));
  console.log(`     PNR         ${bold(pnr)}`);
  console.log(`     bookingId   ${d.bookingId ?? d.id}`);
  console.log(`     status      ${d.status ?? "?"}`);
  console.log("");
  console.log(ok("  The full flow works. Safe to wire into the live site."));
  console.log("");
  return d;
}

function paymentPage() {
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>Sandbox payment</title>
<script src="https://payment-wrapper.liteapi.travel/dist/liteAPIPayment.js?v=a1"></script>
<style>
 body{font-family:system-ui,sans-serif;max-width:560px;margin:40px auto;padding:0 20px;color:#14213d}
 .card{border:2px solid #14213d;padding:20px;margin-top:20px}
 .note{background:#fff8e1;border:2px solid #b7791f;padding:12px;font-size:14px}
 code{background:#eee;padding:2px 6px}
</style></head>
<body>
 <h1>Sandbox payment</h1>
 <p>Charging <b>$${state.total} ${state.currency}</b> — sandbox only, no real money.</p>
 <div class="note">
   Test card <code>4242 4242 4242 4242</code><br>
   Any future expiry · any CVC · any postcode
 </div>
 <div class="card"><div id="targetElement"></div></div>
<script>
  const cfg = {
    publicKey: "sandbox",
    secretKey: ${JSON.stringify(state.secretKey)},
    returnUrl: "http://localhost:${PORT}/done",
    targetElement: "#targetElement",
    appearance: { theme: "flat" },
    options: { business: { name: "My Travel Royalties" } }
  };
  document.addEventListener("DOMContentLoaded", () => new LiteAPIPayment(cfg).handlePayment());
</script>
</body></html>`;
}

function serve() {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url, `http://localhost:${PORT}`);

      if (url.pathname === "/") {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end(paymentPage());
        return;
      }

      if (url.pathname === "/done") {
        try {
          const booking = await step5_book();
          res.writeHead(200, { "Content-Type": "text/html" });
          res.end(
            `<body style="font-family:system-ui;max-width:560px;margin:40px auto">
             <h1 style="color:#0f766e">Booking confirmed</h1>
             <p>PNR <b>${booking.airlinePnr ?? booking.bookingReference ?? "—"}</b></p>
             <p>Booking ID ${booking.bookingId ?? booking.id}</p>
             <p>You can close this tab.</p></body>`
          );
          setTimeout(() => { server.close(); resolve(booking); }, 400);
        } catch (e) {
          console.error(bad(`\n  Booking failed: ${e.message}`));
          console.error(dim(`  ${JSON.stringify(e.payload ?? {}).slice(0, 500)}`));
          res.writeHead(500, { "Content-Type": "text/html" });
          res.end(`<pre>${e.message}\n\n${JSON.stringify(e.payload ?? {}, null, 2)}</pre>`);
          setTimeout(() => { server.close(); reject(e); }, 400);
        }
        return;
      }

      res.writeHead(404).end("not found");
    });

    server.listen(PORT, () => {
      console.log(bold("\n[4/5] Payment form ready."));
      console.log("");
      console.log("      Open " + bold(`http://localhost:${PORT}`));
      console.log("      Pay with " + bold("4242 4242 4242 4242") + dim(" (any future expiry, any CVC)"));
      console.log("");
      console.log(dim("      Waiting for payment…"));
    });
  });
}

try {
  console.log(bold("\n  LiteAPI sandbox booking test"));
  console.log(dim(`  key ${KEY.slice(0, 12)}…  ${ORIGIN}->${DEST}  ${DEPART}`));

  await step1_search();
  await step2_verify();
  await step3_prebook();
  await serve();
  process.exit(0);
} catch (e) {
  console.error(bad(`\n  FAILED: ${e.message}`));
  if (e.payload) console.error(dim(`  ${JSON.stringify(e.payload, null, 2).slice(0, 900)}`));
  console.error("");
  process.exit(1);
}
