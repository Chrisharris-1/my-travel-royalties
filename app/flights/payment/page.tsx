"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export const dynamic = "force-dynamic";

declare global {
  interface Window {
    LiteAPIPayment?: new (config: Record<string, unknown>) => {
      handlePayment: () => void;
    };
  }
}

const SDK_SRC = "https://payment-wrapper.liteapi.travel/dist/liteAPIPayment.js?v=a1";

export default function PaymentPage() {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<{
    total: number;
    currency: string;
  } | null>(null);
  const mounted = useRef(false);

  useEffect(() => {
    // The SDK mutates the DOM; mounting it twice duplicates the card form.
    if (mounted.current) return;
    mounted.current = true;

    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("session");
    const secretKey = params.get("k");
    const publicKey = params.get("env");
    const total = Number(params.get("total") ?? 0);
    const currency = params.get("currency") ?? "USD";

    if (!sessionId || !secretKey || !publicKey) {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setError("This payment link is incomplete. Please start again.");
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setStatus("error");
      return;
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
    setSummary({ total, currency });

    const script = document.createElement("script");
    script.src = SDK_SRC;
    script.async = true;

    script.onload = () => {
      if (!window.LiteAPIPayment) {
        // eslint-disable-next-line react-hooks/exhaustive-deps
        setError("The payment form failed to initialise.");
        // eslint-disable-next-line react-hooks/exhaustive-deps
        setStatus("error");
        return;
      }

      const returnUrl = `${window.location.origin}/flights/confirmation?session=${encodeURIComponent(sessionId)}`;

      try {
        const payment = new window.LiteAPIPayment({
          // Must match the environment of the API key that minted the intent.
          publicKey,
          secretKey,
          returnUrl,
          targetElement: "#liteapi-payment",
          appearance: { theme: "flat" },
          options: { business: { name: "My Travel Royalties" } },
        });
        payment.handlePayment();
        // eslint-disable-next-line react-hooks/exhaustive-deps
        setStatus("ready");
      } catch {
        // eslint-disable-next-line react-hooks/exhaustive-deps
        setError("The payment form could not be loaded.");
        // eslint-disable-next-line react-hooks/exhaustive-deps
        setStatus("error");
      }
    };

    script.onerror = () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setError("Could not reach the payment provider.");
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setStatus("error");
    };

    document.body.appendChild(script);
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

      <div className="section-heading">
        <p className="eyebrow">Secure payment</p>
        <h1>Complete your booking</h1>
      </div>

      {summary && summary.total > 0 && (
        <div className="pay-summary">
          <span>Amount due</span>
          <strong>
            {new Intl.NumberFormat("en-US", {
              style: "currency",
              currency: summary.currency,
            }).format(summary.total)}
          </strong>
        </div>
      )}

      {status === "error" && (
        <div className="alert alert-danger" role="alert">
          <strong>Payment unavailable</strong>
          <p>{error}</p>
          <Link className="primary-action" href="/flights">
            Start again
          </Link>
        </div>
      )}

      <div className="payment-shell">
        {status === "loading" && (
          <p className="muted">Loading secure payment form…</p>
        )}
        {/* LiteAPI's wrapper renders Stripe Elements into this node. */}
        <div id="liteapi-payment" />
      </div>

      <p className="pay-note">
        Do not refresh or close this page while payment is processing. Card
        details are handled by the payment provider and never touch MTR servers.
      </p>
    </main>
  );
}
