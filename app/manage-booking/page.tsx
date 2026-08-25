"use client";

import Link from "next/link";
import { useState } from "react";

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

type Booking = {
  bookingId: string;
  pnr: string | null;
  status: string;
  total: number | null;
  currency: string | null;
  passengers: Array<{ firstName: string; lastName: string }>;
  segments: Segment[];
};

type Quote = {
  confidence: string;
  isRefundable: boolean;
  isVoidable: boolean;
  refundAmount: number;
  penaltyAmount: number;
  currency: string;
  destination: string | null;
  hasVouchers: boolean;
};

const money = (n: number, c = "USD") =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: c }).format(n);

const time = (iso: string) => (iso ? iso.split("T")[1]?.slice(0, 5) ?? "--:--" : "--:--");

const date = (iso: string) =>
  iso
    ? new Date(iso).toLocaleDateString("en-US", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "";

const dur = (m: number) => `${Math.floor(m / 60)}h ${m % 60}m`;

export default function ManageBookingPage() {
  const [pnr, setPnr] = useState("");
  const [lastName, setLastName] = useState("");
  const [booking, setBooking] = useState<Booking | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [cancelResult, setCancelResult] = useState<{
    status: string;
    cancellationFee: number;
    refundAmount: number;
    currency: string;
    pending: boolean;
  } | null>(null);

  async function lookup() {
    setError(null);
    setBooking(null);
    setQuote(null);
    setCancelResult(null);

    if (!pnr.trim() || !lastName.trim()) {
      setError("Enter both your booking reference and last name.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/bookings/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pnr, lastName }),
      });
      const data = (await res.json()) as {
        booking?: Booking;
        cancellation?: Quote | null;
        error?: string;
      };

      if (!res.ok || !data.booking) {
        setError(data.error ?? "We could not find that booking.");
        return;
      }

      setBooking(data.booking);
      setQuote(data.cancellation ?? null);
    } catch {
      setError("Could not reach the booking service. Please call (888) 398-2677.");
    } finally {
      setBusy(false);
    }
  }

  async function doCancel() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/bookings/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pnr, lastName }),
      });
      const data = (await res.json()) as {
        result?: {
          status: string;
          cancellationFee: number;
          refundAmount: number;
          currency: string;
          pending: boolean;
        };
        error?: string;
      };

      if (!res.ok || !data.result) {
        setError(data.error ?? "We could not cancel this booking.");
        return;
      }

      setCancelResult(data.result);
      setConfirmingCancel(false);
    } catch {
      setError("Could not reach the booking service. Please call (888) 398-2677.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page-shell">
      <nav className="topbar">
        <Link className="brand" href="/" aria-label="MTR home">
          <span>MTR</span>
        </Link>
        <div className="nav-actions">
          <Link className="nav-link" href="/flights">
            Book flights
          </Link>
          <a className="nav-link" href="tel:+18883982677">
            (888) 398-2677
          </a>
        </div>
      </nav>

      <div className="section-heading">
        <p className="eyebrow">Manage booking</p>
        <h1>Find your reservation</h1>
      </div>

      <div className="search-card">
        <div className="search-grid">
          <div className="field">
            <label htmlFor="pnr">Booking reference</label>
            <input
              id="pnr"
              value={pnr}
              maxLength={8}
              placeholder="e.g. QR7X2M"
              autoComplete="off"
              onChange={(e) => setPnr(e.target.value.toUpperCase())}
            />
          </div>
          <div className="field">
            <label htmlFor="lastName">Last name</label>
            <input
              id="lastName"
              value={lastName}
              placeholder="As on the booking"
              autoComplete="family-name"
              onChange={(e) => setLastName(e.target.value)}
            />
          </div>
        </div>

        <button
          type="button"
          className="primary-action search-submit"
          onClick={lookup}
          disabled={busy}
        >
          {busy ? "Searching…" : "Find booking"}
        </button>
      </div>

      {error && (
        <div className="alert alert-danger" role="alert">
          <strong>Not found</strong>
          <p>{error}</p>
        </div>
      )}

      {cancelResult && (
        <div
          className={`alert ${cancelResult.pending ? "alert-warning" : "alert-danger"}`}
          role="status"
        >
          <strong>
            {cancelResult.pending
              ? "Cancellation submitted"
              : "Booking cancelled"}
          </strong>
          <p>
            {cancelResult.pending
              ? "The airline is confirming your cancellation. Your booking stays active until they finalise it — we will email you."
              : "This booking has been cancelled."}
          </p>
          <p>
            Refund{" "}
            <b>{money(cancelResult.refundAmount, cancelResult.currency)}</b>
            {cancelResult.cancellationFee > 0 && (
              <>
                {" · fee retained "}
                <b>{money(cancelResult.cancellationFee, cancelResult.currency)}</b>
              </>
            )}
          </p>
          <p className="alert-detail">
            Refunds usually settle to the original payment method within 5-10
            business days.
          </p>
        </div>
      )}

      {booking && !cancelResult && (
        <div className="review-layout">
          <section className="review-main">
            <article className="itinerary-card">
              <div className="pnr">
                <span>Booking reference</span>
                <strong>{booking.pnr ?? booking.bookingId}</strong>
              </div>

              <p className="muted">
                Status: <b>{booking.status}</b>
              </p>

              {booking.passengers.length > 0 && (
                <p className="muted">
                  Travellers:{" "}
                  {booking.passengers
                    .map((p) => `${p.firstName} ${p.lastName}`)
                    .join(", ")}
                </p>
              )}

              {booking.segments.length === 0 && (
                <p className="muted">
                  Itinerary details are not available here. Call (888) 398-2677 and
                  we will read them to you.
                </p>
              )}

              {booking.segments.map((s, i) => (
                <div className="itin-segment" key={`${s.flightNumber}-${i}`}>
                  <div className="itin-carrier">
                    {s.carrierLogo && (
                      <img src={s.carrierLogo} alt="" width={32} height={32} />
                    )}
                    <div>
                      <strong>{s.carrierName}</strong>
                      <span>
                        {s.carrierCode} {s.flightNumber} · {date(s.departureTime)}
                      </span>
                      {s.operatedBy && <em>Operated by {s.operatedBy}</em>}
                    </div>
                  </div>

                  <div className="itin-route">
                    <div>
                      <strong>{time(s.departureTime)}</strong>
                      <span>
                        {s.originCode} · {s.originName}
                      </span>
                    </div>
                    <div className="itin-arrow">{dur(s.durationMinutes)}</div>
                    <div>
                      <strong>{time(s.arrivalTime)}</strong>
                      <span>
                        {s.destinationCode} · {s.destinationName}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </article>

            {confirmingCancel && quote && (
              <article className="rules-card">
                <h2>Cancel this booking</h2>

                <div className="alert alert-warning">
                  <strong>This cannot be undone.</strong>
                  <p>
                    Estimated refund{" "}
                    <b>{money(quote.refundAmount, quote.currency)}</b>
                    {quote.penaltyAmount > 0 && (
                      <>
                        {" after a penalty of "}
                        <b>{money(quote.penaltyAmount, quote.currency)}</b>
                      </>
                    )}
                    .
                  </p>
                  <p className="alert-detail">
                    This is the maximum the airline may refund, not a guaranteed
                    amount. The final figure is set when the cancellation
                    completes and may be lower.
                  </p>
                  {quote.hasVouchers && (
                    <p className="alert-detail">
                      This airline may refund as travel credit rather than cash.
                    </p>
                  )}
                </div>

                <div className="hero-actions">
                  <button
                    type="button"
                    className="primary-action"
                    onClick={doCancel}
                    disabled={busy}
                  >
                    {busy ? "Cancelling…" : "Yes, cancel this booking"}
                  </button>
                  <button
                    type="button"
                    className="secondary-action"
                    onClick={() => setConfirmingCancel(false)}
                    disabled={busy}
                  >
                    Keep my booking
                  </button>
                </div>
              </article>
            )}
          </section>

          <aside className="review-aside">
            <div className="price-summary">
              <h2>Your booking</h2>

              {booking.total !== null && (
                <div className="price-total">
                  <span>Paid</span>
                  <strong>{money(booking.total, booking.currency ?? "USD")}</strong>
                </div>
              )}

              {quote && (
                <ul className="fare-notes" style={{ marginTop: 12 }}>
                  <li className={quote.isRefundable ? "ok" : "warn"}>
                    {quote.isRefundable ? "Refundable" : "Non-refundable"}
                  </li>
                  {quote.isVoidable && <li className="ok">Within void window</li>}
                  {quote.confidence !== "confirmed" && (
                    <li>Refund estimate is approximate</li>
                  )}
                </ul>
              )}

              {!booking.status.toUpperCase().startsWith("CANCELLED") &&
                quote &&
                !confirmingCancel && (
                  <button
                    type="button"
                    className="secondary-action full"
                    onClick={() => setConfirmingCancel(true)}
                  >
                    Cancel booking
                  </button>
                )}

              <a className="primary-action full" href="tel:+18883982677">
                Call your TRM
              </a>

              <p className="muted" style={{ marginTop: 10 }}>
                Changes to dates, names or seats are handled by your Travel
                Relationship Manager by phone.
              </p>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
