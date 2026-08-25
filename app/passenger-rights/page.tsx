import type { Metadata } from "next";
import SiteNav from "../components/SiteNav";
import SiteFooter from "../components/SiteFooter";
import { PHONE_HREF } from "../components/SiteNav";

export const metadata: Metadata = {
  title: "Rights & government data | My Travel Royalties",
  description: "Entitlements differ by route, carrier and jurisdiction. We track which rules apply to your itinerary so you are not reading regulations at an airport gate.",
};

export default function Page() {
  return (
    <>
      <main className="page-shell">
        <SiteNav />

        <section className="content-hero">
          <p className="eyebrow">Know where you stand</p>
          <h1>Your passenger rights, in plain language.</h1>
          <p className="lead">Entitlements differ by route, carrier and jurisdiction. We track which rules apply to your itinerary so you are not reading regulations at an airport gate.</p>
        </section>

        <section className="content-sections">
          <article>
            <h2>United States</h2>
            <p>US Department of Transportation rules govern refunds for cancelled and significantly changed flights, and set out what carriers must disclose.</p>
          </article>
          <article>
            <h2>European Union & UK</h2>
            <p>EU261 and its UK equivalent can entitle passengers to care and, in some cases, compensation for delays, cancellations and denied boarding.</p>
          </article>
          <article>
            <h2>Elsewhere</h2>
            <p>Other jurisdictions have their own frameworks, and carrier conditions of carriage apply throughout.</p>
          </article>

        </section>

        <p className="content-note">This is general information, not legal advice. Eligibility depends on the specific itinerary, carrier and circumstances.</p>

        <section className="content-cta">
          <h2>Ask about your itinerary</h2>
          <div className="hero-actions">
            <a className="primary-action" href={PHONE_HREF}>
              Ask about your itinerary
            </a>
            <a className="secondary-action" href="mailto:contact@mytravelroyalties.com">
              Email the team
            </a>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
