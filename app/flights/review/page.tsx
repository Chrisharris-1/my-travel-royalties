"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import PassengerForm from "../../components/PassengerForm";
import type { PassengerPayload } from "../../components/PassengerForm";

export const dynamic = "force-dynamic";

type Segment = {
  originCode: string;
  originName: string;
  destinationCode: string;
  destinationName: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  carrierName: string;
  carrierCode: string;
  carrierLogo: string;
  operatedBy: string | null;
  flightNumber: string;
  direction: string;
};

type VerifiedOffer = {
  offerId: string;
  expiration: string;
  total: number;
  currency: string;
  base: number;
  taxes: number;
  fees: number;
  fareFamily: string | null;
  cabin: string | null;
  seatsRemaining: number | null;
  passengers: { adults: number; children: number; infants: number };
  refundable: boolean;
  changeable: boolean;
  terms: Array<{ level: string; message: string }>;
  includedBags: Array<{ description: string; pieces: number; weightKg?: number }>;
  paidBags: Array<{
    description: string;
    pieces: number;
    weightKg?: number;
    amount: number;
    currency: string;
  }>;
  seatReservation: string | null;
  segments: Segment[];
  priceChange: {
    changed: boolean;
    oldTotal: number;
    newTotal: number;
    messages: string[];
    cabinChanged: boolean;
    fareChanged: boolean;
  } | null;
};

function money(n: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
  }).format(n);
}

function fmtTime(iso: string) {
  return iso ? iso.split("T")[1]?.slice(0, 5) ?? "--:--" : "--:--";
}

function fmtDate(iso: string) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function fmtDur(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/** Counts down to offer expiry; offers are held only a few minutes. */
function useCountdown(expiration: string) {
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    if (!expiration) return;
    const target = new Date(expiration).getTime();

    const tick = () => setLeft(Math.max(0, target - Date.now()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [expiration]);

  if (left === null) return { label: null, expired: false };
  if (left === 0) return { label: null, expired: true };

  const mins = Math.floor(left / 60000);
  const secs = Math.floor((left % 60000) / 1000);
  return {
    label: `${mins}:${String(secs).padStart(2, "0")}`,
    expired: false,
  };
}

export default function ReviewPage() {
  const [offer, setOffer] = useState<VerifiedOffer | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [priceAccepted, setPriceAccepted] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const countdown = useCountdown(offer?.expiration ?? "");

  const verify = useCallback(async (offerId: string) => {
    // eslint-disable-next-line react-hooks/exhaustive-deps
    setStatus("loading");
    try {
      const res = await fetch("/api/flights/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offerId }),
      });
      const data = (await res.json()) as {
        offer?: VerifiedOffer;
        sessionId?: string;
        error?: string;
      };

      if (!res.ok || !data.offer) {
        // eslint-disable-next-line react-hooks/exhaustive-deps
        setError(data.error ?? "Could not confirm this fare.");
        // eslint-disable-next-line react-hooks/exhaustive-deps
        setStatus("error");
        return;
      }

      // eslint-disable-next-line react-hooks/exhaustive-deps
      setOffer(data.offer);
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setSessionId(data.sessionId ?? null);
      // If the price moved, force explicit re-consent before continuing.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setPriceAccepted(!data.offer.priceChange?.changed);
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setStatus("ready");
    } catch {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setError("Could not reach the fare service.");
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    const offerId = new URLSearchParams(window.location.search).get("offerId");
    if (!offerId) {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setError("No flight selected.");
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setStatus("error");
      return;
    }
    void verify(offerId);
  }, [verify]);

  async function handlePassengers(payload: PassengerPayload) {
    if (!sessionId || !offer) return;
    // eslint-disable-next-line react-hooks/exhaustive-deps
    setSubmitting(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    setError(null);

    try {
      const res = await fetch("/api/checkout/prebook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          contact: payload.contact,
          passengers: payload.passengers,
          acceptedPrice: offer.total,
        }),
      });

      const data = (await res.json()) as {
        secretKey?: string;
        publicKey?: string;
        total?: number;
        currency?: string;
        error?: string;
      };

      if (!res.ok || !data.secretKey) {
        // eslint-disable-next-line react-hooks/exhaustive-deps
        setError(data.error ?? "We could not hold this fare.");
        // eslint-disable-next-line react-hooks/exhaustive-deps
        setStatus("error");
        return;
      }

      // Hand off to the LiteAPI payment wrapper. The secret key is a
      // single-use Stripe client_secret, not a credential.
      const q = new URLSearchParams({
        session: sessionId,
        k: data.secretKey,
        env: data.publicKey ?? "sandbox",
        total: String(data.total ?? offer.total),
        currency: data.currency ?? offer.currency,
      });
      window.location.href = `/flights/payment?${q.toString()}`;
    } catch {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setError("Could not reach the booking service.");
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setStatus("error");
    } finally {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setSubmitting(false);
    }
  }

  if (status === "loading") {
    return (
      <main className="page-shell">
        <div className="loading-state">
          <div className="skeleton-row" />
          <p>Confirming this fare with the airline…</p>
        </div>
      </main>
    );
  }

  if (status === "error" || !offer) {
    return (
      <main className="page-shell">
        <nav className="topbar">
          <Link className="brand" href="/">
            <span>MTR</span>
          </Link>
        </nav>
        <div className="empty-state">
          <h2>Fare unavailable</h2>
          <p>{error}</p>
          <Link className="primary-action" href="/flights">
            Search again
          </Link>
        </div>
      </main>
    );
  }

  const paxCount =
    offer.passengers.adults +
    offer.passengers.children +
    offer.passengers.infants;

  const outbound = offer.segments.filter((s) => s.direction === "OUTBOUND");
  const inbound = offer.segments.filter((s) => s.direction === "INBOUND");

  return (
    <main className="page-shell">
      <nav className="topbar">
        <Link className="brand" href="/" aria-label="MTR home">
          <span>MTR</span>
        </Link>
        <div className="nav-actions">
          <Link className="nav-link" href="/flights">
            Back to results
          </Link>
          <a className="nav-link" href="tel:+18883982677">
            (888) 398-2677
          </a>
        </div>
      </nav>

      <div className="section-heading">
        <p className="eyebrow">Review and confirm</p>
        <h1>Your itinerary</h1>
      </div>

      {countdown.expired && (
        <div className="alert alert-danger" role="alert">
          <strong>This fare has expired.</strong>
          <p>Prices are held briefly by the airline. Search again for current fares.</p>
          <Link className="primary-action" href="/flights">
            Search again
          </Link>
        </div>
      )}

      {offer.priceChange?.changed && !countdown.expired && (
        <div className="alert alert-warning" role="alert">
          <strong>The price changed while you were choosing.</strong>
          <p>
            This fare is now{" "}
            <b>{money(offer.priceChange.newTotal, offer.currency)}</b>{" "}
            {offer.priceChange.newTotal > offer.priceChange.oldTotal
              ? "higher"
              : "lower"}{" "}
            than the {money(offer.priceChange.oldTotal, offer.currency)} shown
            in search.
          </p>
          {offer.priceChange.messages.map((m) => (
            <p key={m} className="alert-detail">
              {m}
            </p>
          ))}
          <label className="checkbox">
            <input
              type="checkbox"
              checked={priceAccepted}
              onChange={(e) => setPriceAccepted(e.target.checked)}
            />
            I accept the updated price of {money(offer.total, offer.currency)}
          </label>
        </div>
      )}

      <div className="review-layout">
        <section className="review-main">
          <article className="itinerary-card">
            {[
              { segs: outbound, label: "Outbound" },
              { segs: inbound, label: "Return" },
            ]
              .filter((g) => g.segs.length > 0)
              .map((group) => (
                <div className="itin-leg" key={group.label}>
                  <h2>{group.label}</h2>
                  <p className="itin-date">
                    {fmtDate(group.segs[0].departureTime)}
                  </p>

                  {group.segs.map((s, i) => (
                    <div className="itin-segment" key={`${s.flightNumber}-${i}`}>
                      <div className="itin-carrier">
                        {s.carrierLogo && (
                          <img src={s.carrierLogo} alt="" width={32} height={32} />
                        )}
                        <div>
                          <strong>{s.carrierName}</strong>
                          <span>
                            {s.carrierCode} {s.flightNumber}
                          </span>
                          {s.operatedBy && <em>Operated by {s.operatedBy}</em>}
                        </div>
                      </div>

                      <div className="itin-route">
                        <div>
                          <strong>{fmtTime(s.departureTime)}</strong>
                          <span>
                            {s.originCode} · {s.originName}
                          </span>
                        </div>
                        <div className="itin-arrow">
                          {fmtDur(s.durationMinutes)}
                        </div>
                        <div>
                          <strong>{fmtTime(s.arrivalTime)}</strong>
                          <span>
                            {s.destinationCode} · {s.destinationName}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
          </article>

          <article className="rules-card">
            <h2>Fare rules and baggage</h2>

            <ul className="rules-list">
              {offer.terms.map((t, i) => (
                <li key={`${t.message}-${i}`} className={`rule-${t.level}`}>
                  {t.message}
                </li>
              ))}
            </ul>

            <div className="bag-block">
              <h3>Included</h3>
              {offer.includedBags.length ? (
                <ul>
                  {offer.includedBags.map((b, i) => (
                    <li key={i}>
                      {b.pieces} × {b.description}
                      {b.weightKg ? ` (${b.weightKg}kg)` : ""}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No baggage included in this fare.</p>
              )}

              {offer.paidBags.length > 0 && (
                <>
                  <h3>Available to add</h3>
                  <ul>
                    {offer.paidBags.map((b, i) => (
                      <li key={i}>
                        {b.description}
                        {b.weightKg ? ` up to ${b.weightKg}kg` : ""} —{" "}
                        <b>{money(b.amount, b.currency)}</b>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {offer.seatReservation && (
                <p className="muted">Seats: {offer.seatReservation}</p>
              )}
            </div>
          </article>

          <PassengerForm
            adults={offer.passengers.adults}
            childCount={offer.passengers.children}
            infantCount={offer.passengers.infants}
            disabled={countdown.expired || !priceAccepted || submitting}
            onSubmit={handlePassengers}
          />
        </section>

        <aside className="review-aside">
          <div className="price-summary">
            <h2>Price</h2>

            {countdown.label && (
              <p className="hold-timer">
                Fare held for <strong>{countdown.label}</strong>
              </p>
            )}

            <dl>
              <div>
                <dt>Base fare</dt>
                <dd>{money(offer.base, offer.currency)}</dd>
              </div>
              <div>
                <dt>Taxes</dt>
                <dd>{money(offer.taxes, offer.currency)}</dd>
              </div>
              {offer.fees > 0 && (
                <div>
                  <dt>Fees</dt>
                  <dd>{money(offer.fees, offer.currency)}</dd>
                </div>
              )}
            </dl>

            <div className="price-total">
              <span>Total</span>
              <strong>{money(offer.total, offer.currency)}</strong>
            </div>

            <p className="muted">
              For {paxCount} passenger{paxCount === 1 ? "" : "s"}
              {offer.cabin ? ` · ${offer.cabin}` : ""}
              {offer.fareFamily ? ` · ${offer.fareFamily}` : ""}
            </p>

            {offer.seatsRemaining !== null && offer.seatsRemaining <= 4 && (
              <p className="scarcity">
                Only {offer.seatsRemaining} seats left at this fare
              </p>
            )}

            <a className="secondary-action full" href="tel:+18883982677">
              Book by phone
            </a>
          </div>
        </aside>
      </div>
    </main>
  );
}
