"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export const dynamic = "force-dynamic";

type Booking = {
  bookingId: string;
  bookingRef: string | null;
  status: string;
  total: number | null;
  currency: string | null;
};

export default function ConfirmationPage() {
  const [state, setState] = useState<
    "working" | "confirmed" | "pending" | "error"
  >("working");
  const [booking, setBooking] = useState<Booking | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const ran = useRef(false);

  useEffect(() => {
    // The customer has already paid at this point — never fire this twice.
    if (ran.current) return;
    ran.current = true;

    const sessionId = new URLSearchParams(window.location.search).get("session");
    if (!sessionId) {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setMessage("We could not identify this booking.");
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setState("error");
      return;
    }

    void (async () => {
      try {
        const res = await fetch("/api/checkout/book", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId }),
        });
        const data = (await res.json()) as {
          booking?: Booking;
          pending?: boolean;
          message?: string;
          error?: string;
        };

        if (data.booking) {
          // eslint-disable-next-line react-hooks/exhaustive-deps
          setBooking(data.booking);
          // eslint-disable-next-line react-hooks/exhaustive-deps
          setState("confirmed");
          return;
        }

        if (res.status === 202 || data.pending) {
          // eslint-disable-next-line react-hooks/exhaustive-deps
          setMessage(data.message ?? "We are confirming your booking.");
          // eslint-disable-next-line react-hooks/exhaustive-deps
          setState("pending");
          return;
        }

        // eslint-disable-next-line react-hooks/exhaustive-deps
        setMessage(data.error ?? "We could not confirm this booking.");
        // eslint-disable-next-line react-hooks/exhaustive-deps
        setState("error");
      } catch {
        // eslint-disable-next-line react-hooks/exhaustive-deps
        setMessage(
          "We lost connection while confirming. Your payment may have gone " +
            "through — please call (888) 398-2677 before trying again."
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps
        setState("error");
      }
    })();
  }, []);

  return (
    <main className="page-shell">
      <nav className="topbar">
        <Link className="brand" href="/" aria-label="MTR home">
          <span>MTR</span>
        </Link>
        <a className="nav-link" href="tel:+18883982677">
          (888) 398-2677
        </a>
      </nav>

      {state === "working" && (
        <div className="loading-state">
          <div className="skeleton-row" />
          <p>Confirming your booking with the airline…</p>
        </div>
      )}

      {state === "confirmed" && booking && (
        <section className="confirm-card">
          <p className="eyebrow">Confirmed</p>
          <h1>You&rsquo;re booked</h1>

          {booking.bookingRef && (
            <div className="pnr">
              <span>Airline reference</span>
              <strong>{booking.bookingRef}</strong>
            </div>
          )}

          <dl className="confirm-details">
            <div>
              <dt>Booking ID</dt>
              <dd>{booking.bookingId}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>{booking.status}</dd>
            </div>
            {booking.total !== null && (
              <div>
                <dt>Total paid</dt>
                <dd>
                  {new Intl.NumberFormat("en-US", {
                    style: "currency",
                    currency: booking.currency ?? "USD",
                  }).format(booking.total)}
                </dd>
              </div>
            )}
          </dl>

          <p className="muted">
            A confirmation email is on its way. Keep the airline reference for
            check-in.
          </p>

          <Link className="primary-action" href="/flights">
            Book another trip
          </Link>
        </section>
      )}

      {state === "pending" && (
        <div className="alert alert-warning" role="status">
          <strong>Payment received</strong>
          <p>{message}</p>
          <a className="primary-action" href="tel:+18883982677">
            Call (888) 398-2677
          </a>
        </div>
      )}

      {state === "error" && (
        <div className="alert alert-danger" role="alert">
          <strong>Something went wrong</strong>
          <p>{message}</p>
          <a className="primary-action" href="tel:+18883982677">
            Call (888) 398-2677
          </a>
        </div>
      )}
    </main>
  );
}
