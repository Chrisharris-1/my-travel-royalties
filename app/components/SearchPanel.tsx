"use client";

import { useEffect, useId, useRef, useState } from "react";

export type SearchTab = "flights" | "hotels" | "tours";

type Airport = { iata: string; name: string; city: string; country: string };
type Place = { placeId: string; name: string; address: string };

const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (iso: string, n: number) =>
  new Date(new Date(iso).getTime() + n * 86400_000).toISOString().slice(0, 10);

/* ---------------- shared autocomplete ---------------- */

function Autocomplete<T>({
  label,
  placeholder,
  value,
  onChange,
  onPick,
  endpoint,
  parse,
  render,
  minChars = 2,
  skipIf,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  onPick: (item: T) => void;
  endpoint: (q: string) => string;
  parse: (json: unknown) => T[];
  render: (item: T) => { primary: string; secondary: string };
  minChars?: number;
  skipIf?: (v: string) => boolean;
}) {
  const id = useId();
  const [options, setOptions] = useState<T[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = value.trim();
    if (q.length < minChars || skipIf?.(q)) {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      setOptions([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(endpoint(q), { signal: controller.signal });
        // eslint-disable-next-line react-hooks/exhaustive-deps
        setOptions(parse(await res.json()));
        // eslint-disable-next-line react-hooks/exhaustive-deps
        setOpen(true);
      } catch {
        /* aborted */
      }
    }, 260);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  return (
    <div className="field airport-field" ref={box}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        maxLength={60}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => options.length && setOpen(true)}
      />
      {open && options.length > 0 && (
        <ul className="airport-options" role="listbox">
          {options.map((o, i) => {
            const r = render(o);
            return (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(o);
                    // eslint-disable-next-line react-hooks/exhaustive-deps
                    setOpen(false);
                  }}
                >
                  <strong>{r.primary}</strong>
                  <span>{r.secondary}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ---------------- panel ---------------- */

export default function SearchPanel({
  initialTab = "flights",
  compact = false,
}: {
  initialTab?: SearchTab;
  compact?: boolean;
}) {
  const [tab, setTab] = useState<SearchTab>(initialTab);
  const [error, setError] = useState<string | null>(null);

  /* flights */
  const [tripType, setTripType] = useState<"round" | "oneway">("round");
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [departDate, setDepartDate] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [adults, setAdults] = useState("1");
  const [cabinClass, setCabinClass] = useState("ECONOMY");

  /* hotels + tours */
  const [placeLabel, setPlaceLabel] = useState("");
  const [placeId, setPlaceId] = useState("");
  const [checkin, setCheckin] = useState("");
  const [checkout, setCheckout] = useState("");
  const [guests, setGuests] = useState("2");
  const [rooms, setRooms] = useState("1");

  function go(path: string, params: Record<string, string>) {
    window.location.href = `${path}?${new URLSearchParams(params).toString()}`;
  }

  function submit() {
    // eslint-disable-next-line react-hooks/exhaustive-deps
    setError(null);

    if (tab === "flights") {
      if (!/^[A-Za-z]{3}$/.test(origin.trim()))
        return setError("Pick a departure airport from the list.");
      if (!/^[A-Za-z]{3}$/.test(destination.trim()))
        return setError("Pick an arrival airport from the list.");
      if (origin.trim().toUpperCase() === destination.trim().toUpperCase())
        return setError("Departure and arrival must be different.");
      if (!departDate) return setError("Choose a departure date.");
      if (tripType === "round" && !returnDate)
        return setError("Choose a return date, or switch to one way.");

      const p: Record<string, string> = {
        origin: origin.trim().toUpperCase(),
        destination: destination.trim().toUpperCase(),
        departDate,
        adults,
        cabinClass,
      };
      if (tripType === "round") p.returnDate = returnDate;
      return go("/flights", p);
    }

    if (!placeId) return setError("Choose a destination from the list.");

    if (tab === "hotels") {
      if (!checkin || !checkout) return setError("Choose your dates.");
      if (checkout <= checkin) return setError("Check-out must be after check-in.");
      return go("/hotels", {
        placeId,
        place: placeLabel,
        checkin,
        checkout,
        adults: guests,
        rooms,
      });
    }

    return go("/tours-cruises", { placeId, place: placeLabel });
  }

  const TABS: Array<{ id: SearchTab; label: string }> = [
    { id: "flights", label: "Flights" },
    { id: "hotels", label: "Hotels" },
    { id: "tours", label: "Tours & cruises" },
  ];

  return (
    <div className={`search-card${compact ? " compact" : ""}`}>
      <div className="product-tabs" role="tablist" aria-label="What to book">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={tab === t.id ? "active" : ""}
            onClick={() => {
              // eslint-disable-next-line react-hooks/exhaustive-deps
              setTab(t.id);
              // eslint-disable-next-line react-hooks/exhaustive-deps
              setError(null);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "flights" && (
        <>
          <div className="trip-toggle" role="group" aria-label="Trip type">
            <button
              type="button"
              className={tripType === "round" ? "active" : ""}
              onClick={() => setTripType("round")}
            >
              Round trip
            </button>
            <button
              type="button"
              className={tripType === "oneway" ? "active" : ""}
              onClick={() => setTripType("oneway")}
            >
              One way
            </button>
          </div>

          <div className="search-grid">
            <Autocomplete<Airport>
              label="From"
              placeholder="City or airport"
              value={origin}
              onChange={setOrigin}
              onPick={(a) => setOrigin(a.iata)}
              endpoint={(q) => `/api/airports?q=${encodeURIComponent(q)}`}
              parse={(j) => (j as { airports?: Airport[] }).airports ?? []}
              render={(a) => ({
                primary: a.iata,
                secondary: `${a.city}, ${a.country} — ${a.name}`,
              })}
              skipIf={(v) => /^[A-Za-z]{3}$/.test(v)}
            />

            <Autocomplete<Airport>
              label="To"
              placeholder="City or airport"
              value={destination}
              onChange={setDestination}
              onPick={(a) => setDestination(a.iata)}
              endpoint={(q) => `/api/airports?q=${encodeURIComponent(q)}`}
              parse={(j) => (j as { airports?: Airport[] }).airports ?? []}
              render={(a) => ({
                primary: a.iata,
                secondary: `${a.city}, ${a.country} — ${a.name}`,
              })}
              skipIf={(v) => /^[A-Za-z]{3}$/.test(v)}
            />

            <div className="field">
              <label htmlFor="departDate">Depart</label>
              <input
                id="departDate"
                type="date"
                min={today()}
                value={departDate}
                onChange={(e) => {
                  // eslint-disable-next-line react-hooks/exhaustive-deps
                  setDepartDate(e.target.value);
                  if (returnDate && returnDate < e.target.value) {
                    // eslint-disable-next-line react-hooks/exhaustive-deps
                    setReturnDate(plusDays(e.target.value, 7));
                  }
                }}
              />
            </div>

            <div className="field">
              <label htmlFor="returnDate">Return</label>
              <input
                id="returnDate"
                type="date"
                min={departDate || today()}
                value={returnDate}
                disabled={tripType === "oneway"}
                onChange={(e) => setReturnDate(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="adults">Travellers</label>
              <select
                id="adults"
                value={adults}
                onChange={(e) => setAdults(e.target.value)}
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                  <option key={n} value={String(n)}>
                    {n} {n === 1 ? "traveller" : "travellers"}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="cabinClass">Cabin</label>
              <select
                id="cabinClass"
                value={cabinClass}
                onChange={(e) => setCabinClass(e.target.value)}
              >
                <option value="ECONOMY">Economy</option>
                <option value="PREMIUM_ECONOMY">Premium economy</option>
                <option value="BUSINESS">Business</option>
                <option value="FIRST">First</option>
              </select>
            </div>
          </div>
        </>
      )}

      {tab !== "flights" && (
        <div className="search-grid">
          <Autocomplete<Place>
            label={tab === "hotels" ? "Destination" : "Where to"}
            placeholder="City or region"
            value={placeLabel}
            onChange={(v) => {
              // eslint-disable-next-line react-hooks/exhaustive-deps
              setPlaceLabel(v);
              // eslint-disable-next-line react-hooks/exhaustive-deps
              setPlaceId("");
            }}
            onPick={(p) => {
              // eslint-disable-next-line react-hooks/exhaustive-deps
              setPlaceLabel(`${p.name}${p.address ? `, ${p.address}` : ""}`);
              // eslint-disable-next-line react-hooks/exhaustive-deps
              setPlaceId(p.placeId);
            }}
            endpoint={(q) => `/api/places?q=${encodeURIComponent(q)}`}
            parse={(j) => (j as { places?: Place[] }).places ?? []}
            render={(p) => ({ primary: p.name, secondary: p.address })}
          />

          {tab === "hotels" && (
            <>
              <div className="field">
                <label htmlFor="checkin">Check in</label>
                <input
                  id="checkin"
                  type="date"
                  min={today()}
                  value={checkin}
                  onChange={(e) => {
                    // eslint-disable-next-line react-hooks/exhaustive-deps
                    setCheckin(e.target.value);
                    if (!checkout || checkout <= e.target.value) {
                      // eslint-disable-next-line react-hooks/exhaustive-deps
                      setCheckout(plusDays(e.target.value, 2));
                    }
                  }}
                />
              </div>

              <div className="field">
                <label htmlFor="checkout">Check out</label>
                <input
                  id="checkout"
                  type="date"
                  min={checkin ? plusDays(checkin, 1) : today()}
                  value={checkout}
                  onChange={(e) => setCheckout(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="guests">Guests</label>
                <select
                  id="guests"
                  value={guests}
                  onChange={(e) => setGuests(e.target.value)}
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={String(n)}>
                      {n} {n === 1 ? "guest" : "guests"}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="rooms">Rooms</label>
                <select
                  id="rooms"
                  value={rooms}
                  onChange={(e) => setRooms(e.target.value)}
                >
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={String(n)}>
                      {n} {n === 1 ? "room" : "rooms"}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
        </div>
      )}

      {error && (
        <p className="search-error" role="alert">
          {error}
        </p>
      )}

      <button type="button" className="primary-action search-submit" onClick={submit}>
        {tab === "flights"
          ? "Search flights"
          : tab === "hotels"
            ? "Search hotels"
            : "Explore tours & cruises"}
      </button>
    </div>
  );
}
