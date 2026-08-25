"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SearchPanel from "../components/SearchPanel";

export const dynamic = "force-dynamic";

type Tour = {
  tourId: string; title: string; photo: string | null;
  duration: string | null; rating: number | null; reviewCount: number | null;
  from: number | null; currency: string | null;
};

export default function ToursPage() {
  const [results, setResults] = useState<Tour[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "unavailable" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (!sp.get("placeId")) return;

    void (async () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setStatus("loading");
      try {
        const res = await fetch(`/api/tours/search?${sp.toString()}`);
        const data = (await res.json()) as {
          results?: Tour[]; error?: string; notEnabled?: boolean;
        };

        if (data.notEnabled) {
          // eslint-disable-next-line react-hooks/exhaustive-deps
          setMessage(data.error ?? null);
          // eslint-disable-next-line react-hooks/exhaustive-deps
          setStatus("unavailable");
          return;
        }
        if (!res.ok) {
          // eslint-disable-next-line react-hooks/exhaustive-deps
          setMessage(data.error ?? "Search failed.");
          // eslint-disable-next-line react-hooks/exhaustive-deps
          setStatus("error");
          return;
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
        setResults(data.results ?? []);
        // eslint-disable-next-line react-hooks/exhaustive-deps
        setStatus("done");
      } catch {
        // eslint-disable-next-line react-hooks/exhaustive-deps
        setMessage("Could not reach the tour service.");
        // eslint-disable-next-line react-hooks/exhaustive-deps
        setStatus("error");
      }
    })();
  }, []);

  return (
    <main className="page-shell">
      <nav className="topbar">
        <Link className="brand" href="/" aria-label="MTR home"><span>MTR</span></Link>
        <div className="nav-actions">
          <Link className="nav-link" href="/flights">Flights</Link>
          <a className="nav-link" href="tel:+18883982677">(888) 398-2677</a>
        </div>
      </nav>

      <div className="section-heading">
        <p className="eyebrow">Tours &amp; cruises</p>
        <h1>Curated journeys</h1>
      </div>

      <SearchPanel initialTab="tours" compact />

      <section className="results-section" aria-live="polite">
        {status === "loading" && (
          <div className="loading-state"><div className="skeleton-row" /><p>Finding experiences…</p></div>
        )}

        {(status === "idle" || status === "unavailable") && (
          <div className="concierge-card">
            <p className="eyebrow">Concierge arranged</p>
            <h2>Tours and cruises are planned with your TRM.</h2>
            <p>
              {message ??
                "Tell us where you want to go and your Travel Relationship Manager will build the itinerary around you — routing, cabins, shore excursions and transfers."}
            </p>
            <div className="hero-actions">
              <a className="primary-action" href="tel:+18883982677">Call (888) 398-2677</a>
              <a className="secondary-action" href="mailto:contact@mytravelroyalties.com">Email the team</a>
            </div>
          </div>
        )}

        {status === "error" && (
          <div className="empty-state"><h2>Unavailable</h2><p>{message}</p></div>
        )}

        {status === "done" && (
          results.length === 0 ? (
            <div className="empty-state">
              <h2>Nothing found there yet</h2>
              <p>Try a nearby city, or call us and we will arrange it directly.</p>
            </div>
          ) : (
            <ul className="hotel-list">
              {results.map((t) => (
                <li key={t.tourId} className="hotel-card">
                  <div className="hotel-photo">
                    {t.photo ? <img src={t.photo} alt="" loading="lazy" />
                      : <div className="photo-fallback" aria-hidden="true" />}
                  </div>
                  <div className="hotel-body">
                    <h3>{t.title}</h3>
                    {t.duration && <p className="hotel-meta">{t.duration}</p>}
                    {t.rating !== null && (
                      <p className="hotel-rating">
                        <strong>{t.rating.toFixed(1)}</strong>
                        {t.reviewCount ? <span> · {t.reviewCount.toLocaleString()} reviews</span> : null}
                      </p>
                    )}
                  </div>
                  <div className="hotel-price">
                    {t.from !== null && (
                      <>
                        <span className="per-pax">from</span>
                        <strong>
                          {new Intl.NumberFormat("en-US", {
                            style: "currency", currency: t.currency ?? "USD", maximumFractionDigits: 0,
                          }).format(t.from)}
                        </strong>
                      </>
                    )}
                    <a className="primary-action" href="tel:+18883982677">Enquire</a>
                  </div>
                </li>
              ))}
            </ul>
          )
        )}
      </section>
    </main>
  );
}
