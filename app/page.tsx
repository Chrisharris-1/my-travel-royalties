import Link from "next/link";
import type { CSSProperties } from "react";
import SearchPanel from "./components/SearchPanel";
import { airlines, logoUrl } from "./data/airlines";

export const metadata = {
  title: "MTR | Airline Travel Agency",
  description:
    "MTR helps travelers compare major airlines, routes, cabins, and booking support.",
};

export default function Home() {
  return (
    <main className="page-shell">
      <nav className="topbar">
        <Link className="brand" href="/" aria-label="MTR home">
          <span>MTR</span>
        </Link>
        <div className="nav-actions">
          <Link className="nav-link" href="/flights">
            Flights
          </Link>
          <Link className="nav-link" href="/hotels">
            Hotels
          </Link>
          <Link className="nav-link" href="/tours-cruises">
            Tours
          </Link>
          <Link className="nav-link" href="/manage-booking">
            Manage booking
          </Link>
          <a className="nav-link" href="#airlines">
            Airlines
          </a>
          <a className="nav-link" href="tel:+18883982677">
            (888) 398-2677
          </a>
        </div>
      </nav>

      <section className="home-hero">
        <div className="hero-copy">
          <p className="eyebrow">Airline-first travel planning</p>
          <h1>MTR</h1>
          <p className="lead">
            Compare airline cabins, routes, alliances, and booking support from
            one clean travel desk.
          </p>
          <div className="hero-actions">
            <Link href="/flights" className="primary-action">
              Search flights
            </Link>
            <a href="#airlines" className="secondary-action">
              Browse airlines
            </a>
          </div>
        </div>
        <div className="logo-cloud" aria-label="Featured airline logos">
          {airlines.slice(0, 4).map((airline) => (
            <Link
              href={`/airlines/${airline.slug}`}
              className="cloud-logo"
              key={airline.slug}
              aria-label={`Open ${airline.name}`}
            >
              <img src={logoUrl(airline.iata)} alt={`${airline.name} logo`} />
            </Link>
          ))}
        </div>
      </section>

      <section className="home-search" aria-label="Search flights, hotels and tours">
        <SearchPanel initialTab="flights" />
      </section>

      <section className="booking-strip" aria-label="MTR booking highlights">
        <span>Flight matching</span>
        <span>Cabin advice</span>
        <span>Route support</span>
        <span>Fare watch</span>
      </section>

      <section className="airline-section" id="airlines">
        <div className="section-heading">
          <p className="eyebrow">Choose an airline</p>
          <h2>Separate pages for every airline</h2>
        </div>
        <div className="airline-grid">
          {airlines.map((airline) => (
            <Link
              href={`/airlines/${airline.slug}`}
              className="airline-card"
              key={airline.slug}
              style={{ "--accent": airline.accent } as CSSProperties}
            >
              <div className="card-logo">
                <img src={logoUrl(airline.iata)} alt={`${airline.name} logo`} />
              </div>
              <div>
                <p>{airline.alliance}</p>
                <h3>{airline.name}</h3>
                <span>{airline.fare}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
