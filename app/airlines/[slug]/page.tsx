import Link from "next/link";
import type { CSSProperties } from "react";
import { airlines, getAirline, logoUrl } from "../../data/airlines";

type Props = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return airlines.map((airline) => ({ slug: airline.slug }));
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const airline = getAirline(slug);

  return {
    title: airline ? `${airline.name} | MTR` : "Airline | MTR",
    description: airline
      ? `Explore ${airline.name} fares, cabins, routes, and MTR planning support.`
      : "Explore airline travel planning with MTR.",
  };
}

export default async function AirlinePage({ params }: Props) {
  const { slug } = await params;
  const airline = getAirline(slug);

  if (!airline) {
    return (
      <main className="page-shell">
        <section className="not-found">
          <p className="eyebrow">MTR airlines</p>
          <h1>That airline page is not available.</h1>
          <Link className="text-link" href="/">
            Back to all airlines
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="page-shell">
      <nav className="topbar">
        <Link className="brand" href="/" aria-label="MTR home">
          <span>MTR</span>
        </Link>
        <Link className="nav-link" href="/">
          All airlines
        </Link>
      </nav>

      <section
        className="airline-hero"
        style={{ "--accent": airline.accent } as CSSProperties}
      >
        <div className="logo-panel">
          <img src={logoUrl(airline.iata)} alt={`${airline.name} logo`} />
        </div>
        <div>
          <p className="eyebrow">{airline.alliance}</p>
          <h1>{airline.name}</h1>
          <p className="lead">{airline.note}</p>
          <div className="hero-actions">
            <a href={`https://${airline.domain}`} className="primary-action">
              Visit airline
            </a>
            <a href="tel:+18883982677" className="secondary-action">
              (888) 398-2677
            </a>
          </div>
        </div>
      </section>

      <section className="details-grid" aria-label={`${airline.name} travel details`}>
        <article>
          <span>Hub</span>
          <strong>{airline.hub}</strong>
        </article>
        <article>
          <span>Cabins</span>
          <strong>{airline.cabin}</strong>
        </article>
        <article>
          <span>Popular routes</span>
          <strong>{airline.route}</strong>
        </article>
        <article>
          <span>Sample fare</span>
          <strong>{airline.fare}</strong>
        </article>
      </section>

      <section className="support-band">
        <div>
          <p className="eyebrow">MTR booking support</p>
          <h2>What we handle for {airline.name}</h2>
        </div>
        <div className="perk-list">
          {airline.perks.map((perk) => (
            <span key={perk}>{perk}</span>
          ))}
        </div>
      </section>
    </main>
  );
}
