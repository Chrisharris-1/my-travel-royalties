#!/usr/bin/env node
/**
 * LIVE production smoke test: book a refundable fare, confirm the PNR, then
 * void it inside the cancellation window.
 *
 *   cp scripts/traveller.example.json scripts/traveller.json
 *   # fill in YOUR OWN real details
 *   LITEAPI_KEY=<production key> node scripts/live-void-test.mjs
 *
 * This charges a real card and creates a real airline reservation.
 *
 * It must be YOUR identity. Booking under a fabricated name or invented
 * passport number violates airline and GDS agency terms and is what agency
 * debit memos exist for. The script refuses to run on placeholder values.
 */

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import readline from "node:readline/promises";
import { styleText } from "node:util";

const BASE = "https://api.liteapi.travel/v3.0";
const PORT = Number(process.env.PORT ?? 8788);
const KEY = process.env.LITEAPI_KEY ?? "";
const MAX_PRICE = Number(process.env.MAX_PRICE ?? 600);
const ORIGIN = process.env.ORIGIN ?? "JFK";
const DEST = process.env.DEST ?? "LHR";
const DEPART =
  process.env.DEPART ??
  new Date(Date.now() + 60 * 86400_000).toISOString().slice(0, 10);

const ok = (s) => styleText("green", s);
const bad = (s) => styleText(["red", "bold"], s);
const warn = (s) => styleText("yellow", s);
const dim = (s) => styleText("gray", s);
const bold = (s) => styleText("bold", s);

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = async (q) => (await rl.question(q)).trim();

/* ---------------- guards ---------------- */

if (!KEY) {
  console.error(bad("LITEAPI_KEY is not set."));
  process.exit(1);
}

const TRAVELLER_PATH = path.join(import.meta.dirname, "traveller.json");
if (!fs.existsSync(TRAVELLER_PATH)) {
  console.error(bad("\n  scripts/traveller.json not found.\n"));
  console.error("  cp scripts/traveller.example.json scripts/traveller.json");
  console.error("  …then fill in your own real details.\n");
  process.exit(1);
}

const traveller = JSON.parse(fs.readFileSync(TRAVELLER_PATH, "utf8"));

// Refuse placeholder / obviously fake identities.
const PLACEHOLDERS = [
  "test", "example", "placeholder", "traveller", "traveler",
  "john doe", "jane doe", "firstname", "lastname", "changeme",
  "x12345678", "123456789", "aaaaaaaa",
];

function assertReal(obj, label) {
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v !== "string" || !v.trim()) {
      console.error(bad(`\n  ${label}.${k} is empty. Fill in traveller.json.\n`));
      process.exit(1);
    }
    if (PLACEHOLDERS.some((p) => v.toLowerCase().includes(p))) {
      console.error(bad(`\n  ${label}.${k} = "${v}" looks like a placeholder.\n`));
      console.error("  This creates a REAL airline reservation. It must be your");
      console.error("  own real name and passport — fictitious bookings breach");
      console.error("  airline agency terms.\n");
      process.exit(1);
    }
  }
}

assertReal(traveller.contact ?? {}, "contact");
assertReal(traveller.passenger ?? {}, "passenger");

/* ---------------- api ---------------- */

async function api(p, { method = "GET", body } = {}) {
  const res = await fetch(`${BASE}${p}`, {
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
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 400) }; }
  if (!res.ok) {
    const e = new Error(`${res.status} ${p}`);
    e.status = res.status; e.payload = json;
    throw e;
  }
  return { json, status: res.status };
}

const unwrap = (r) => (Array.isArray(r?.data) ? r.data[0] : r?.data);
const money = (n, c = "USD") =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: c }).format(n);

const state = {};

/* ---------------- steps ---------------- */

async function search() {
  console.log(bold(`\n[1/6] Searching REFUNDABLE fares ${ORIGIN} -> ${DEST} on ${DEPART}…`));

  const { json } = await api("/flights/rates", {
    method: "POST",
    body: {
      legs: [{ origin: ORIGIN, destination: DEST, date: DEPART, direction: "OUTBOUND" }],
      adults: 1,
      currency: "USD",
      filters: {
        maxStops: 0,
        showCheapestOfferOnly: true,
        refundableOnly: true,
        maxPrice: MAX_PRICE,
      },
      sort: { sortBy: "price", sortOrder: "asc" },
    },
  });

  const journeys = json.data?.[0]?.journeys ?? [];
  if (!journeys.length) {
    console.error(bad("\n  No refundable fares found under " + money(MAX_PRICE) + "."));
    console.error("  Raise MAX_PRICE, or try other dates/airports.\n");
    console.error(dim("  Do NOT switch to a non-refundable fare for this test —"));
    console.error(dim("  the whole point is that it can be voided.\n"));
    process.exit(1);
  }

  const j = journeys[0];
  state.offerId = j.cheapestOffer.offerId;
  const s = j.segments[0];
  console.log(ok("      ") +
    `${journeys.length} refundable · cheapest ${money(j.cheapestOffer.pricing.display.total)} ` +
    `on ${s.carrier.marketingName} ${s.carrier.marketingCode}${s.flight.marketingNumber}`);
}

async function verify() {
  console.log(bold("\n[2/6] Verifying…"));
  const { json } = await api("/flights/verify", {
    method: "POST",
    body: { offerId: state.offerId },
  });

  const e = unwrap(json);
  const p = e.journey.pricing.display;
  state.total = p.total;
  state.currency = p.currency;
  state.segment = e.journey.segments[0];

  console.log(ok("      ") + `Verified at ${money(p.total, p.currency)}`);

  // Hard stop: a non-refundable fare cannot be voided, so this test would
  // simply burn the money.
  if (!e.journey.terms?.refundable) {
    console.error(bad("\n  This fare came back NON-REFUNDABLE on verify."));
    console.error("  Aborting — it could not be voided and you would lose the fare.\n");
    (e.journey.terms?.summary ?? []).forEach((t) => console.error(dim(`    ${t.message}`)));
    console.error("");
    process.exit(1);
  }

  console.log(ok("      ") + "Confirmed refundable");

  if (p.total > MAX_PRICE) {
    console.error(bad(`\n  Price ${money(p.total)} exceeds MAX_PRICE ${money(MAX_PRICE)}. Aborting.\n`));
    process.exit(1);
  }
}

async function confirmBooking() {
  const s = state.segment;
  console.log(bold("\n──────────────────────────────────────────────"));
  console.log(bold("  ABOUT TO BOOK ON PRODUCTION — REAL MONEY"));
  console.log(bold("──────────────────────────────────────────────"));
  console.log(`  Flight     ${s.carrier.marketingName} ${s.carrier.marketingCode}${s.flight.marketingNumber}`);
  console.log(`  Route      ${s.originCode} -> ${s.destinationCode}  ${s.departureTime.slice(0, 10)}`);
  console.log(`  Passenger  ${traveller.passenger.firstName} ${traveller.passenger.lastName}`);
  console.log(`  Charge     ${bold(money(state.total, state.currency))}`);
  console.log("");
  console.log(warn("  Your card will be charged now and refunded on void."));
  console.log(warn("  Refunds typically take 5-10 business days to settle."));
  console.log("");

  const a = await ask('  Type BOOK to continue (anything else aborts): ');
  if (a !== "BOOK") {
    console.log(dim("\n  Aborted. Nothing was booked.\n"));
    process.exit(0);
  }
}

async function prebook() {
  console.log(bold("\n[3/6] Prebooking…"));
  const { json } = await api("/flights/prebooks", {
    method: "POST",
    body: {
      offerId: state.offerId,
      usePaymentSdk: true,
      contact: traveller.contact,
      passengers: [{ passengerType: 0, ...traveller.passenger }],
    },
  });

  const d = unwrap(json);
  state.prebookId = d.prebookId;
  state.transactionId = d.transactionId;
  state.secretKey = d.secretKey;

  if (!state.secretKey) throw new Error("No secretKey returned from prebook.");
  console.log(ok("      ") + `prebookId ${state.prebookId}`);
}

async function book() {
  console.log(bold("\n[5/6] Confirming booking…"));
  const { json } = await api("/flights/bookings", {
    method: "POST",
    body: {
      prebookId: state.prebookId,
      payment: { method: "TRANSACTION_ID", transactionId: state.transactionId },
    },
  });

  const d = unwrap(json);
  state.bookingId = d.bookingId ?? d.id;
  state.pnr = d.airlinePnr ?? d.bookingReference ?? null;

  console.log(ok("\n  BOOKED"));
  console.log(`     PNR        ${bold(state.pnr ?? "(none)")}`);
  console.log(`     bookingId  ${bold(state.bookingId)}`);
  console.log("");
  console.log(bad("  WRITE THE BOOKING ID DOWN NOW."));
  console.log(bad("  If anything below fails, cancel it manually in the dashboard."));
  return d;
}

async function voidBooking() {
  console.log(bold("\n[6/6] Quoting cancellation…"));

  const { json: quote } = await api(
    `/flights/bookings/${encodeURIComponent(state.bookingId)}/cancellations`
  );
  const q = unwrap(quote);

  console.log(`      voidable    ${q.isVoidable ? ok("yes") : warn("no")}`);
  console.log(`      refundable  ${q.isRefundable ? ok("yes") : warn("no")}`);
  console.log(`      confidence  ${q.confidence ?? "?"}`);
  if (q.refund) console.log(`      refund      ${money(q.refund.amount ?? 0, q.refund.currency ?? state.currency)} ${dim("(potential max, not guaranteed)")}`);
  if (q.penalty) console.log(`      penalty     ${money(q.penalty.amount ?? 0, q.penalty.currency ?? state.currency)}`);
  if (q.destination) console.log(`      refund to   ${q.destination}`);

  console.log("");
  const a = await ask("  Type VOID to cancel this booking now: ");
  if (a !== "VOID") {
    console.log(bad(`\n  NOT CANCELLED. Booking ${state.bookingId} is still live.`));
    console.log(bad("  Cancel it manually or you will be charged.\n"));
    return;
  }

  const { json: res, status } = await api(
    `/flights/bookings/${encodeURIComponent(state.bookingId)}/cancellations`,
    { method: "POST" }
  );
  const r = unwrap(res);

  console.log("");
  if (status === 202) {
    console.log(warn("  CANCELLATION SUBMITTED — awaiting airline confirmation."));
    console.log(dim("  Status stays CONFIRMED until the airline finalises it."));
  } else {
    console.log(ok("  CANCELLED"));
  }
  console.log(`     status   ${r.status ?? "?"}`);
  console.log(`     fee      ${money(r.cancellation_fee ?? 0, r.currency ?? state.currency)}`);
  console.log(`     refund   ${money(r.refund_amount ?? 0, r.currency ?? state.currency)}`);
  if (r.vouchers?.length) console.log(warn(`     NOTE: refunded as voucher, not cash.`));
  console.log("");

  if ((r.cancellation_fee ?? 0) > 0) {
    console.log(warn(`  A fee of ${money(r.cancellation_fee, r.currency ?? state.currency)} was retained.`));
  }
}

/* ---------------- payment server ---------------- */

function paymentPage() {
  return `<!doctype html><html><head><meta charset="utf-8"><title>Payment</title>
<script src="https://payment-wrapper.liteapi.travel/dist/liteAPIPayment.js?v=a1"></script>
<style>body{font-family:system-ui;max-width:560px;margin:40px auto;padding:0 20px;color:#14213d}
.card{border:2px solid #14213d;padding:20px;margin-top:20px}
.live{background:#fee;border:2px solid #b91c1c;padding:12px;font-weight:700}</style></head>
<body><h1>Live payment</h1>
<div class="live">PRODUCTION — your card will really be charged
${money(state.total, state.currency)}. It is refunded when the booking is voided.</div>
<div class="card"><div id="targetElement"></div></div>
<script>
document.addEventListener("DOMContentLoaded",()=>new LiteAPIPayment({
  publicKey:"live",
  secretKey:${JSON.stringify(state.secretKey)},
  returnUrl:"http://localhost:${PORT}/done",
  targetElement:"#targetElement",
  appearance:{theme:"flat"},
  options:{business:{name:"My Travel Royalties"}}
}).handlePayment());
</script></body></html>`;
}

function serve() {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      const u = new URL(req.url, `http://localhost:${PORT}`);
      if (u.pathname === "/") {
        res.writeHead(200, { "Content-Type": "text/html" }).end(paymentPage());
        return;
      }
      if (u.pathname === "/done") {
        res.writeHead(200, { "Content-Type": "text/html" })
          .end("<body style='font-family:system-ui;margin:40px'>Payment received. Return to your terminal.</body>");
        server.close();
        try { await book(); await voidBooking(); resolve(); }
        catch (e) { reject(e); }
        return;
      }
      res.writeHead(404).end();
    });
    server.listen(PORT, () => {
      console.log(bold("\n[4/6] Payment form ready."));
      console.log("\n      Open " + bold(`http://localhost:${PORT}`));
      console.log(dim("      Use your real card. It is refunded on void.\n"));
    });
  });
}

/* ---------------- main ---------------- */

try {
  console.log(bad("\n  LIVE PRODUCTION TEST — real booking, real charge"));
  console.log(dim(`  ${traveller.passenger.firstName} ${traveller.passenger.lastName} · ${ORIGIN}->${DEST} · ${DEPART}`));

  await search();
  await verify();
  await confirmBooking();
  await prebook();
  await serve();
  rl.close();
  process.exit(0);
} catch (e) {
  console.error(bad(`\n  FAILED: ${e.message}`));
  if (e.payload) console.error(dim(JSON.stringify(e.payload, null, 2).slice(0, 800)));
  if (state.bookingId) {
    console.error(bad(`\n  A BOOKING EXISTS: ${state.bookingId}`));
    console.error(bad("  CANCEL IT MANUALLY IN THE DASHBOARD.\n"));
  }
  rl.close();
  process.exit(1);
}
