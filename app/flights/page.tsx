"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import SearchPanel from "../components/SearchPanel";
import FlightResults from "../components/FlightResults";
import type { FlightResult } from "../components/FlightResults";

export const dynamic = "force-dynamic";

type Status = "idle" | "loading" | "done" | "error";

export default function FlightsPage() {
  const [results, setResults] = useState<FlightResult[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [passengers, setPassengers] = useState(1);

  const runSearch = useCallback(async (query: URLSearchParams) => {
    setStatus("loading");
    setError(null);
    setPassengers(Number(query.get("adults") ?? 1));

    // Keep the URL shareable / refreshable.
    window.history.replaceState(null, "", `/flights?${query.toString()}`);

    try {
      const res = await fetch(`/api/flights/search?${query.toString()}`);
      const data = (await res.json()) as {
        results?: FlightResult[];
        error?: string;
      };

      if (!res.ok || data.error) {
        setResults([]);
        setError(data.error ?? "Search failed. Please try again.");
        setStatus("error");
        return;
      }

      setResults(data.results ?? []);
      setStatus("done");
    } catch {
      setResults([]);
      setError("Could not reach the flight search service.");
      setStatus("error");
    }
  }, []);

  // Run automatically when the page is opened with query params.
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get("origin") && sp.get("destination") && sp.get("departDate")) {
      void runSearch(sp);
    }
  }, [runSearch]);

  return (
    <main className="page-shell">
      <nav className="topbar">
        <Link className="brand" href="/" aria-label="MTR home">
          <span>MTR</span>
        </Link>
        <div className="nav-actions">
          <Link className="nav-link" href="/">
            Airlines
          </Link>
          <a className="nav-link" href="tel:+18883982677">
            (888) 398-2677
          </a>
        </div>
      </nav>

      <section className="search-section">
        <div className="section-heading">
          <p className="eyebrow">Flight search</p>
          <h1>Find your flight</h1>
        </div>
        <SearchPanel initialTab="flights" compact />
      </section>

      <section className="results-section" aria-live="polite">
        {status === "loading" && (
          <div className="loading-state">
            <div className="skeleton-row" />
            <div className="skeleton-row" />
            <div className="skeleton-row" />
            <p>Checking live fares…</p>
          </div>
        )}

        {status === "error" && (
          <div className="empty-state">
            <h2>Search unavailable</h2>
            <p>{error}</p>
          </div>
        )}

        {status === "done" && (
          <FlightResults results={results} passengers={passengers} />
        )}

        {status === "idle" && (
          <div className="empty-state">
            <h2>Where are you headed?</h2>
            <p>
              Enter your route and dates above to compare live fares across
              airlines.
            </p>
          </div>
        )}
      </section>
    </main>
  );
}
