"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import SearchPanel from "../components/SearchPanel";

export const dynamic = "force-dynamic";

type Hotel = {
  hotelId: string; name: string; photo: string | null; address: string; city: string;
  stars: number | null; rating: number | null; reviewCount: number | null;
  offerId: string; roomName: string; boardName: string;
  total: number; currency: string; suggestedPrice: number | null;
  refundable: boolean; cancelBy: string | null; taxesAtProperty: number; nights: number;
};

const money = (n: number, c = "USD") =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: c, maximumFractionDigits: 0 }).format(n);

export default function HotelsPage() {
  const [results, setResults] = useState<Hotel[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [place, setPlace] = useState("");
  const [sortBy, setSortBy] = useState<"price" | "rating">("price");
  const [refundableOnly, setRefundableOnly] = useState(false);

  const run = useCallback(async (sp: URLSearchParams) => {
    setStatus("loading");
    setError(null);
    try {
      const res = await fetch(`/api/hotels/search?${sp.toString()}`);
      const data = (await res.json()) as { results?: Hotel[]; error?: string };
      if (!res.ok || data.error) {
        setError(data.error ?? "Search failed.");
        setStatus("error");
        return;
      }
      setResults(data.results ?? []);
      setStatus("done");
    } catch {
      setError("Could not reach the hotel search service.");
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    setPlace(sp.get("place") ?? "");
    if (sp.get("placeId") && sp.get("checkin") && sp.get("checkout")) void run(sp);
  }, [run]);

  const shown = (refundableOnly ? results.filter((r) => r.refundable) : results)
    .slice()
    .sort((a, b) =>
      sortBy === "price" ? a.total - b.total : (b.rating ?? 0) - (a.rating ?? 0)
    );

  return (
    <main className="page-shell">
      <nav className="topbar">
        <Link className="brand" href="/" aria-label="MTR home"><span>MTR</span></Link>
        <div className="nav-actions">
          <Link className="nav-link" href="/manage-booking">Manage booking</Link>
          <a className="nav-link" href="tel:+18883982677">(888) 398-2677</a>
        </div>
      </nav>

      <div className="section-heading">
        <p className="eyebrow">Hotels</p>
        <h1>{place ? `Stays in ${place.split(",")[0]}` : "Find a place to stay"}</h1>
      </div>

      <SearchPanel initialTab="hotels" compact />

      <section className="results-section" aria-live="polite">
        {status === "loading" && (
          <div className="loading-state">
            <div className="skeleton-row" /><div className="skeleton-row" />
            <p>Checking live availability…</p>
          </div>
        )}

        {status === "error" && (
          <div className="empty-state"><h2>Search unavailable</h2><p>{error}</p></div>
        )}

        {status === "idle" && (
          <div className="empty-state">
            <h2>Where are you staying?</h2>
            <p>Choose a destination and your dates to see live rates.</p>
          </div>
        )}

        {status === "done" && shown.length === 0 && (
          <div className="empty-state">
            <h2>No availability</h2>
            <p>Try different dates, or relax the refundable filter.</p>
          </div>
        )}

        {status === "done" && shown.length > 0 && (
          <>
            <div className="results-toolbar">
              <p className="results-count"><strong>{shown.length}</strong> {shown.length === 1 ? "property" : "properties"}</p>
              <div className="toolbar-controls">
                <label className="checkbox">
                  <input type="checkbox" checked={refundableOnly}
                    onChange={(e) => setRefundableOnly(e.target.checked)} />
                  Free cancellation
                </label>
                <label className="sort-control">
                  Sort
                  <select value={sortBy} onChange={(e) => setSortBy(e.target.value as "price" | "rating")}>
                    <option value="price">Lowest price</option>
                    <option value="rating">Best rated</option>
                  </select>
                </label>
              </div>
            </div>

            <ul className="hotel-list">
              {shown.map((h) => (
                <li key={h.hotelId} className="hotel-card">
                  <div className="hotel-photo">
                    {h.photo
                      ? <img src={h.photo} alt="" loading="lazy" />
                      : <div className="photo-fallback" aria-hidden="true" />}
                  </div>

                  <div className="hotel-body">
                    <h3>{h.name}</h3>
                    <p className="hotel-meta">
                      {h.stars ? `${"★".repeat(Math.round(h.stars))} · ` : ""}
                      {h.address}{h.city ? `, ${h.city}` : ""}
                    </p>
                    {h.rating !== null && (
                      <p className="hotel-rating">
                        <strong>{h.rating.toFixed(1)}</strong>
                        {h.reviewCount ? <span> · {h.reviewCount.toLocaleString()} reviews</span> : null}
                      </p>
                    )}
                    <p className="hotel-room">{h.roomName} · {h.boardName}</p>
                    <p className={h.refundable ? "ok-line" : "warn-line"}>
                      {h.refundable
                        ? h.cancelBy
                          ? `Free cancellation until ${h.cancelBy.slice(0, 10)}`
                          : "Free cancellation"
                        : "Non-refundable"}
                    </p>
                  </div>

                  <div className="hotel-price">
                    {h.suggestedPrice && (
                      <s className="was-price">{money(h.suggestedPrice, h.currency)}</s>
                    )}
                    <strong>{money(h.total, h.currency)}</strong>
                    <span className="per-pax">
                      total · {h.nights} {h.nights === 1 ? "night" : "nights"}
                    </span>
                    {h.taxesAtProperty > 0 && (
                      <p className="at-property">
                        + {money(h.taxesAtProperty, h.currency)} taxes payable at the property
                      </p>
                    )}
                    <a className="primary-action" href="tel:+18883982677">Reserve</a>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </main>
  );
}
