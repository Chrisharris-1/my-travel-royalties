# MTR — Airline travel agency site

A clean full-stack starter running on
[vinext](https://github.com/cloudflare/vinext), with optional Cloudflare D1 and
Drizzle support.

## Prerequisites

- Node.js `>=22.13.0`

## Quick Start

```bash
npm install
npm run dev
npm run build
```

This starter does not use `wrangler.jsonc`.

## Included Shape

- edit site code under `app/`
- `.openai/hosting.json` declares optional Sites D1 and R2 bindings
- `vite.config.ts` simulates declared bindings for local development
- `db/schema.ts` starts intentionally empty
- `examples/d1/` contains an optional D1 example surface
- `drizzle.config.ts` supports local migration generation when needed

## Workspace Auth Headers

Signed-in visitors receive both `oai-authenticated-user-id` and `oai-authenticated-user-email`. Private Sites require every visitor to sign in; public Sites may also have anonymous visitors, for whom neither header is present.

The user ID is stable for the same user on the same Site and different across Sites. Email and name are intended for display or contact purposes.

SIWC-authenticated workspace sites may also receive
`oai-authenticated-user-full-name` when the user's SIWC profile has a non-empty
`name` claim. The full-name value is percent-encoded UTF-8 and is accompanied by
`oai-authenticated-user-full-name-encoding: percent-encoded-utf-8`.

Treat the full name as optional and fall back to email when it is absent:

```tsx
import { headers } from "next/headers";

export default async function Home() {
  const requestHeaders = await headers();
  const userId = requestHeaders.get("oai-authenticated-user-id");
  const email = requestHeaders.get("oai-authenticated-user-email");
  const encodedFullName = requestHeaders.get("oai-authenticated-user-full-name");
  const fullName =
    encodedFullName &&
    requestHeaders.get("oai-authenticated-user-full-name-encoding") ===
      "percent-encoded-utf-8"
      ? decodeURIComponent(encodedFullName)
      : null;

  const displayName = fullName ?? email;
  // ...
}
```

## Optional Dispatch-Owned ChatGPT Sign-In

Import the ready-to-use helpers from `app/chatgpt-auth.ts` when the site needs
optional or required ChatGPT sign-in:

- Use `getChatGPTUser()` for optional signed-in UI.
- Use `requireChatGPTUser(returnTo)` for server-rendered pages that should send
  anonymous visitors through Sign in with ChatGPT.
- Use `chatGPTSignInPath(returnTo)` and `chatGPTSignOutPath(returnTo)` for
  browser links or actions.
- Pass a same-origin relative `returnTo` path for the destination after sign-in
  or sign-out. The helper validates and safely encodes it.
- Mark protected pages with `export const dynamic = "force-dynamic"` because
  they depend on per-request identity headers.

Dispatch owns `/signin-with-chatgpt`, `/signout-with-chatgpt`, `/callback`, the
OAuth cookies, and identity header injection. Do not implement app routes for
those reserved paths. Routes that do not import and call the helper remain
anonymous-compatible.

SIWC establishes identity only; it does not prove workspace membership. Use the
Sites hosting platform's access policy controls for workspace-wide restrictions,
or enforce explicit server-side membership or allowlist checks.

Use SIWC for account pages, user-specific dashboards, saved records, and write
actions tied to the current ChatGPT user. Leave public content anonymous.

## Useful Commands

- `npm run dev`: start local development
- `npm run build`: verify the vinext build output
- `npm test`: build the starter and verify its rendered loading skeleton
- `npm run db:generate`: generate Drizzle migrations after schema changes

## Learn More

- [vinext Documentation](https://github.com/cloudflare/vinext)
- [Drizzle D1 Guide](https://orm.drizzle.team/docs/get-started/d1-new)


---

## Flight search (LiteAPI)

Live flight search is wired through LiteAPI (Nuitee Connect).

### Configure the API key

The key is read **server-side only**, never exposed to the browser.

```bash
# Production (Cloudflare Worker secret)
npx wrangler secret put LITEAPI_KEY

# Local development
cp .env.example .env   # then paste your SANDBOX key
```

Use the **sandbox** key while building. The production key charges real
cards at the booking step.

### Routes

| Path | Purpose |
| --- | --- |
| `/flights` | Search form + results |
| `/flights/review?offerId=…` | Re-priced offer, fare rules, traveller details |
| `/api/airports?q=` | Airport autocomplete (cached 24h) |
| `/api/flights/search?…` | Flight search (validated, slimmed) |
| `/api/flights/verify` | Re-prices an offer immediately before checkout |

### Why `verify` exists

Fares move between search and booking — currency shifts and inventory
changes both cause it. In testing, a JFK→LHR fare changed price between the
search response and the verify call seconds later.

`/flights/review` therefore:

1. Re-prices the offer on load.
2. Blocks the continue button behind an explicit checkbox if the price moved.
3. Counts down to offer expiry and hard-blocks once expired.

Do not skip this step or book against a price taken from search results.

### Payload trimming

The raw `/flights/rates` response is ~1MB for a single route. `app/lib/liteapi.ts`
maps it to a slim shape server-side (~83% smaller) before it reaches the
browser. This is a requirement on Cloudflare Workers, not an optimisation —
response size and CPU time are both bounded.

## Checkout (LiteAPI payment configuration)

Payment runs entirely on **LiteAPI's payment configuration**. You do **not** need
a Stripe account — Nuitee Connect creates the PaymentIntent server-side during
prebook and is merchant of record. The browser loads LiteAPI's wrapper:

```
https://payment-wrapper.liteapi.travel/dist/liteAPIPayment.js?v=a1
```

Its `publicKey` is the literal string `sandbox` or `live`, and it **must** match
the environment of `LITEAPI_KEY`. Rather than adding a second setting that can
drift, the server derives it from the key prefix (`sand_` → `sandbox`) and sends
it to the payment page.

### Flow

```
/flights              search
   └─ /flights/review      verify → creates server session → passenger details
        └─ POST /api/checkout/prebook   → prebookId + transactionId + secretKey
             └─ /flights/payment        → LiteAPI wrapper (Stripe Elements)
                  └─ /flights/confirmation
                       └─ POST /api/checkout/book → PNR
```

### Sandbox test card

`4242 4242 4242 4242`, any future expiry, any CVC.

### Why there is now a database

`.openai/hosting.json` sets `"d1": "DB"`. This is not optional. LiteAPI's
architecture guide lists browser storage of booking state under *what the
frontend must not do* — a tab close mid-flow would strand a paid customer.

Two tables (`db/schema.ts`):

- `booking_sessions` — ephemeral, TTL-driven, holds the state machine
- `bookings` — permanent record of confirmed bookings

Apply the migration before first run:

```bash
npx wrangler d1 migrations apply DB --local    # dev
npx wrangler d1 migrations apply DB --remote   # production
```

### Rules enforced server-side

- **`transactionId` is never read from the client.** It comes from the session
  row. A client-supplied value is exactly how stale-ID payment failures happen.
- **State transitions are one-directional.** You cannot reach `CONFIRMED`
  without passing through `BOOKING`, or re-book a `CONFIRMED` session.
- **TTLs**: verified 5 min, prebooked 15 min, booking in-flight 2 min.
- **Price changes are never absorbed silently.** `/api/checkout/prebook` rejects
  a mismatch between the accepted price and the verified price.
- **`/flights/bookings` failures after payment do not show an error.** The card
  is already charged, so the route retries 3× (the endpoint is idempotent on
  `prebookId`), then returns `202` and moves the session to
  `PAYMENT_CAPTURED_BOOKING_FAILED` for ops follow-up.

## Webhooks and reconciliation

### Two different failure modes

| Failure | Caught by |
| --- | --- |
| Booking confirmed then later cancelled/changed | LiteAPI booking webhook |
| **Card charged, booking never created** | **Scheduled sweep** |

The second is the one that costs money, and a LiteAPI webhook **cannot** catch
it: no booking exists, so no booking event fires. LiteAPI's architecture guide
recommends reconciling against Stripe `payment_intent.succeeded`, but LiteAPI
owns that Stripe account as merchant of record — you cannot subscribe to it.

So recovery runs server-side and depends on no external callback at all.

### Reconciliation sweep

`app/lib/reconcile.ts` finds sessions stuck in `BOOKING` or
`PAYMENT_CAPTURED_BOOKING_FAILED` for more than 90 seconds and retries
`/flights/bookings`. That call is idempotent on `prebookId`, so a retry is safe
even if an earlier attempt actually succeeded and the response was lost.

After one hour it stops retrying, marks the session for human follow-up, and
logs `ABANDONED — REFUND REQUIRED`. **Alert on that log line.** It means a
customer has paid and has no ticket.

Two ways to run it:

1. **Worker cron** — `worker/index.ts` exports a `scheduled` handler. Configure
   a `* * * * *` trigger on the hosting platform.
2. **External scheduler** — if cron triggers are unavailable:

   ```bash
   curl -X POST https://<your-domain>/api/admin/reconcile \
     -H "Authorization: Bearer $RECONCILE_TOKEN"
   ```

### LiteAPI webhook endpoint

Point the webhook at:

```
https://<your-domain>/api/webhooks/liteapi
```

```bash
npx wrangler secret put LITEAPI_WEBHOOK_SECRET
```

It **fails closed** — without the secret it returns 503 rather than accepting
unsigned requests. An unauthenticated endpoint that flips booking status is not
something to leave open.

Signature verification is HMAC-SHA256, constant-time, accepting hex or base64
with or without a `sha256=` prefix. Tested against tampered bodies, wrong
secrets, truncated and malformed signatures — all rejected.

**One caveat:** LiteAPI's webhook documentation is not currently reachable
(`docs.liteapi.travel/docs/webhooks` returns 404), so the exact signature header
name is unconfirmed. `app/lib/verifySignature.ts` accepts several common
variants. Send one real delivery, check the logs — an unsigned request logs the
full header list — then narrow `HEADER_CANDIDATES` to the single correct value.

The event envelope is parsed tolerantly (`data` / `payload` / root, and
`event` / `type` / `triggerEvent`) for the same reason. Tighten once confirmed.

## Running the sandbox test

Before pointing any real traffic at checkout, prove the flow works:

```bash
LITEAPI_KEY=sand_xxxxxxxx node scripts/sandbox-test.mjs
```

It runs search → verify → prebook, serves the real LiteAPI payment form at
`http://localhost:8788`, and completes the booking when payment succeeds —
printing the PNR.

Test card `4242 4242 4242 4242`, any future expiry, any CVC.

Optional: `ORIGIN=LAX DEST=CDG PORT=9000 node scripts/sandbox-test.mjs`

The script **refuses to run with a non-sandbox key**. It completes a real
booking, so that guard is deliberate — do not remove it.

If it prints a PNR, the whole chain works and the same calls are safe to wire
into production. If it fails, the error and the raw provider payload are printed
so you can see exactly which step broke.

## Live production void test

Proves the real money path end to end without keeping the booking:

```bash
cp scripts/traveller.example.json scripts/traveller.json
# fill in YOUR OWN real name, passport, contact details
LITEAPI_KEY=<production key> node scripts/live-void-test.mjs
```

Searches **refundable fares only**, verifies, books, prints the PNR, quotes the
cancellation, then voids on confirmation.

### It must be your real identity

The script refuses placeholder names and document numbers. Booking under a
fabricated identity creates a real airline reservation under a false passport —
that breaches airline and GDS agency terms and is what agency debit memos are
for. `scripts/traveller.json` is gitignored because it holds passport details.

### Guards

- Aborts if verify reports the fare **non-refundable** (it could not be voided)
- Aborts above `MAX_PRICE` (default $600)
- Requires typing `BOOK` before charging, and `VOID` before cancelling
- On any post-booking failure, prints the booking ID and tells you to cancel
  manually — a live booking is never left silently open

Tune with `ORIGIN=LAX DEST=CDG DEPART=2026-12-01 MAX_PRICE=800`.

Your card is charged for real and refunded on void. Settlement usually takes
5-10 business days.

## Manage booking

`/manage-booking` — PNR + surname lookup, itinerary display, cancellation quote,
and self-service cancellation.

| Route | Purpose |
| --- | --- |
| `/manage-booking` | Customer-facing lookup and cancel |
| `POST /api/bookings/lookup` | PNR + surname -> booking + cancellation quote |
| `POST /api/bookings/cancel` | Re-authorises, then cancels |

### Access control

Lookup requires **both** the PNR and the surname — a PNR alone would let anyone
enumerate other people's itineraries. A wrong PNR and a wrong surname return the
same "not found" response, so the endpoint cannot be used to confirm a PNR
exists.

`/api/bookings/cancel` deliberately does **not** accept a `bookingId`. It takes
PNR + surname, re-resolves the id server-side, and cancels that. Otherwise
anyone holding a booking id could cancel someone else's flight.

### Refund figures are estimates

The cancellation quote returns the **potential maximum** refund. The airline
sets the final figure when the cancellation completes, and it may be lower or
zero. The UI says so explicitly rather than implying a guarantee, and flags
airlines that refund as travel credit instead of cash.

A cancellation returning status `CONFIRMED` means the airline has accepted but
not finalised it — the booking stays active until they do. The UI reports that
as "submitted", not "cancelled".

## Unified search panel

`app/components/SearchPanel.tsx` — one panel, three tabs, used on the homepage,
`/flights`, `/hotels` and `/tours-cruises`.

| Tab | Status | Endpoint |
| --- | --- | --- |
| Flights | live | `/api/flights/search` |
| Hotels | live | `/api/hotels/search` |
| Tours & cruises | **not enabled on your account** | `/api/tours/search` |

### Tours returns 403

`GET /experiences/tours` responds:

```
40301 — Experiences API access is not enabled for this account.
        Please contact support to get access.
```

Experiences is a separately-enabled LiteAPI product. Contact LiteAPI support to
switch it on; the code path is already written and will start returning results
the moment it is. Until then `/tours-cruises` shows a concierge card pointing at
the phone team rather than an error — which matches how you sell tours today
anyway.

### Hotel pricing has two traps

**Metadata arrives separately.** Rates come in `data[]`, hotel names and photos
in a sibling `hotels[]` array. They must be joined on hotel id. Rows that fail
to join are dropped rather than rendered as blank cards.

**Some taxes are not in the total.** `taxesAndFees` entries carry an `included`
flag; excluded ones are collected by the property on arrival. Real example from
your account — Novotel Paris Les Halles: `$1,066.96` total plus `$58.08` city
tax due at check-in. Burying that is the most common cause of "the price
changed" complaints, so it is shown on every card.

`suggestedSellingPrice` is the provider's suggested retail and runs well above
`total` (that Novotel rate suggests $1,493.63). It renders as a strikethrough
only when genuinely higher.

## Add-ons (Uber, eSIM)

Add-ons attach at **hotel** prebook (`POST /rates/prebook`), not flight prebook —
flights use `selectedServices` for seats and bags instead. Hotel checkout was
built to carry them: `POST /api/hotels/prebook` accepts `addonIds`.

### The client never sends a price

`addons[].value` is billed as supplied. **Nothing upstream validates it against
a catalogue.** If the browser could set it, a customer could attach an eSIM at
$0.00, or send a negative value and discount the room.

So the client sends add-on **ids only**. `app/lib/addons.ts` resolves price,
currency and package id server-side. Unknown, disabled, or
missing-context ids are dropped rather than billed. Capped at 5 per booking.

### Before enabling: confirm the package ids

Every catalogue entry is `enabled: false` and has `packageId: undefined`.

LiteAPI's add-on documentation is not reachable and no catalogue endpoint is
exposed on the account, so I could not determine where `package_id` values come
from. **Get them from the LiteAPI dashboard or support**, set them in
`ADDON_CATALOGUE`, then flip `enabled: true`. A wrong package id will either
fail at prebook or provision the wrong product — so the items stay hidden until
you have confirmed them.

The prices in the catalogue are placeholders too. Set them to what you actually
intend to charge.

## Hotel checkout

`POST /api/hotels/prebook` → payment page → `POST /api/checkout/book`.

Reuses the same session store, state machine and reconciliation sweep as
flights. `booking_sessions.product` (`flight` | `hotel`) decides which book
endpoint the confirmation page calls. Flights return an airline PNR, hotels a
property confirmation code; both land in `bookings.booking_ref`.

## What else LiteAPI offers

Not built. Roughly in value order for this business:

| Product | Maps to | Notes |
| --- | --- | --- |
| Experiences / tours | your live `/tours-cruises` | search, availability, prebook, book |
| Loyalty + vouchers | your live `/membership` | points, cashback, discount codes |
| Hotels | new revenue line | search, rates, prebook, book, cancel, amend |
| Seat maps + ancillaries | checkout upsell | `/flights/prebooks/{id}/services` |
| Flight matrix | flexible-date calendar | needs account enablement |
| Analytics | internal dashboard | not public-site material |
| Price index | market research | beta, bills $0.05 per request |

Building all of it is not the goal — most of these only earn their keep if the
matching page is actually part of the business.

## Connecting the domain

`www.mytravelroyalties.com` **already resolves.** Its canonical is
`my-travel-royalties.workspace-157729.chatgpt.site` — an OpenAI Sites
deployment. This build is a *different project on the same platform*
(`.openai/hosting.json` → `appgprj_6a834b2ca02c8191bd8a83912c6785fa`).

So this is a **custom-domain reassignment inside the hosting platform**, not
DNS work. Do not edit GoDaddy records — the domain is already delegated
correctly and changing it would more likely break the site than move it.

### Swap safety

Every URL live on the current site now resolves in this build — verified, 16/16,
no 404s:

```
/  /flights  /hotels  /tours-cruises  /manage-booking  /membership
/corporate  /request-demo  /how-it-works  /passenger-rights
/disruption-support  /senior-travel  /business-travel  /savings
/privacy  /terms  /accessibility
```

### Before you swap — two real gaps

1. **`/privacy`, `/terms` and `/accessibility` are placeholders.** They exist so
   links resolve and nothing 404s, and they say plainly that the policy is being
   finalised with a contact route. They are **not** policies. Replace them with
   your reviewed text before this serves public traffic — a site taking payments
   needs real ones.

2. **`/manage-booking` only sees bookings made through this build.** It queries
   LiteAPI by PNR + surname. Any existing customer whose reservation lives in
   another system will be told it cannot be found. If your current
   `/manage-booking` queries something else, that integration has to be carried
   across or those customers lose access at the moment of the swap.

### Safer sequence

Attach a subdomain first — `book.mytravelroyalties.com` — pointed at this
project. Run the sandbox checkout, click every route, then reassign the apex
once it holds up. Nothing about the live site changes until you decide.

### Phone number

Standardised on **(888) 398-2677** throughout, matching the live header and
footer. Note the live `/flights` page currently shows "(888) 652-6424" as link
text while linking to `tel:+18883982677` — displayed and dialled numbers
disagree. Worth fixing on the live site regardless of what happens here.

## Still outstanding

1. **Confirmation emails.** Nothing is sent on booking. The Resend connector
   would cover this.
2. **Refund automation.** Abandoned sessions are logged, not refunded. Refunds
   are currently a manual dashboard action.
3. **Untested against a live prebook.** The checkout flow was built to the
   documented schema and typechecks, but `POST /flights/prebooks` places a real
   provider hold, so it was never exercised. Run the full sandbox flow with test
   card `4242 4242 4242 4242` before switching `LITEAPI_KEY` to production.
