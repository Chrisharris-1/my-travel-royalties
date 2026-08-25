"use client";

import { useMemo, useState } from "react";

export type Segment = {
  originCode: string;
  destinationCode: string;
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

export type FlightResult = {
  journeyKey: string;
  offerId: string;
  total: number;
  currency: string;
  totalDurationMinutes: number;
  stops: number;
  isCheapest: boolean;
  cabin: string | null;
  fareFamily: string | null;
  seatsRemaining: number | null;
  refundable: boolean;
  changeable: boolean;
  hasCarryOnBag: boolean;
  hasCheckedBag: boolean;
  segments: Segment[];
};

function fmtDuration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function fmtTime(iso: string) {
  if (!iso) return "--:--";
  const [, time] = iso.split("T");
  return time ? time.slice(0, 5) : "--:--";
}

function fmtDate(iso: string) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function money(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

function Leg({ segments, label }: { segments: Segment[]; label: string }) {
  if (!segments.length) return null;

  const first = segments[0];
  const last = segments[segments.length - 1];
  const stops = segments.length - 1;
  const totalMin = segments.reduce((sum, s) => sum + s.durationMinutes, 0);

  return (
    <div className="leg">
      <div className="leg-label">{label}</div>

      <div className="leg-carrier">
        {first.carrierLogo ? (
          <img
            src={first.carrierLogo}
            alt=""
            width={28}
            height={28}
            loading="lazy"
          />
        ) : (
          <span className="carrier-fallback">{first.carrierCode}</span>
        )}
        <div>
          <strong>{first.carrierName}</strong>
          {first.operatedBy && <em>Operated by {first.operatedBy}</em>}
        </div>
      </div>

      <div className="leg-times">
        <div className="endpoint">
          <strong>{fmtTime(first.departureTime)}</strong>
          <span>{first.originCode}</span>
        </div>

        <div className="leg-line">
          <span className="leg-duration">{fmtDuration(totalMin)}</span>
          <div className="line">
            {Array.from({ length: stops }).map((_, i) => (
              <i key={i} />
            ))}
          </div>
          <span className="leg-stops">
            {stops === 0
              ? "Nonstop"
              : `${stops} stop${stops > 1 ? "s" : ""} · ${segments
                  .slice(0, -1)
                  .map((s) => s.destinationCode)
                  .join(", ")}`}
          </span>
        </div>

        <div className="endpoint">
          <strong>{fmtTime(last.arrivalTime)}</strong>
          <span>{last.destinationCode}</span>
        </div>
      </div>

      <div className="leg-date">{fmtDate(first.departureTime)}</div>
    </div>
  );
}

export default function FlightResults({
  results,
  passengers,
}: {
  results: FlightResult[];
  passengers: number;
}) {
  const [sortBy, setSortBy] = useState<"price" | "duration">("price");
  const [nonstopOnly, setNonstopOnly] = useState(false);
  const [visible, setVisible] = useState(12);

  const shown = useMemo(() => {
    const filtered = nonstopOnly
      ? results.filter((r) => r.stops === 0)
      : results;

    return [...filtered].sort((a, b) =>
      sortBy === "price"
        ? a.total - b.total
        : a.totalDurationMinutes - b.totalDurationMinutes
    );
  }, [results, sortBy, nonstopOnly]);

  if (!results.length) {
    return (
      <div className="empty-state">
        <h2>No flights found</h2>
        <p>
          Try shifting your dates by a day or two, or search a nearby airport.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="results-toolbar">
        <p className="results-count">
          <strong>{shown.length}</strong> option{shown.length === 1 ? "" : "s"}
        </p>

        <div className="toolbar-controls">
          <label className="checkbox">
            <input
              type="checkbox"
              checked={nonstopOnly}
              onChange={(e) => setNonstopOnly(e.target.checked)}
            />
            Nonstop only
          </label>

          <label className="sort-control">
            Sort
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "price" | "duration")}
            >
              <option value="price">Cheapest</option>
              <option value="duration">Fastest</option>
            </select>
          </label>
        </div>
      </div>

      <ul className="flight-list">
        {shown.slice(0, visible).map((r) => {
          const outbound = r.segments.filter((s) => s.direction === "OUTBOUND");
          const inbound = r.segments.filter((s) => s.direction === "INBOUND");

          return (
            <li key={r.journeyKey} className="flight-card">
              <div className="flight-legs">
                <Leg segments={outbound} label="Outbound" />
                {inbound.length > 0 && <Leg segments={inbound} label="Return" />}
              </div>

              <div className="flight-price">
                {r.isCheapest && <span className="badge">Best price</span>}
                <strong>{money(r.total, r.currency)}</strong>
                <span className="per-pax">
                  total for {passengers} passenger
                  {passengers === 1 ? "" : "s"}
                </span>

                <ul className="fare-notes">
                  {r.cabin && <li>{r.cabin}</li>}
                  <li>{r.hasCarryOnBag ? "Carry-on included" : "No carry-on"}</li>
                  <li>
                    {r.hasCheckedBag ? "Checked bag included" : "Checked bag extra"}
                  </li>
                  <li className={r.refundable ? "ok" : "warn"}>
                    {r.refundable ? "Refundable" : "Non-refundable"}
                  </li>
                </ul>

                {r.seatsRemaining !== null && r.seatsRemaining <= 4 && (
                  <p className="scarcity">
                    Only {r.seatsRemaining} left at this fare
                  </p>
                )}

                <a
                  className="primary-action"
                  href={`/flights/review?offerId=${encodeURIComponent(r.offerId)}`}
                >
                  Select
                </a>
              </div>
            </li>
          );
        })}
      </ul>

      {visible < shown.length && (
        <button
          type="button"
          className="secondary-action load-more"
          onClick={() => setVisible((v) => v + 12)}
        >
          Show more options
        </button>
      )}
    </>
  );
}
