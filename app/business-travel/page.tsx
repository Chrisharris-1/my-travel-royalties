import type { Metadata } from "next";
import SiteNav from "../components/SiteNav";
import SiteFooter from "../components/SiteFooter";
import { PHONE_HREF } from "../components/SiteNav";

export const metadata: Metadata = {
  title: "Business travel | My Travel Royalties",
  description: "Routing built around meetings rather than the cheapest possible fare, with someone reachable when a schedule moves.",
};

export default function Page() {
  return (
    <>
      <main className="page-shell">
        <SiteNav />

        <section className="content-hero">
          <p className="eyebrow">For individual travellers</p>
          <h1>Get there ready to work.</h1>
          <p className="lead">Routing built around meetings rather than the cheapest possible fare, with someone reachable when a schedule moves.</p>
        </section>

        <section className="content-sections">
          <article>
            <h2>Schedule-first routing</h2>
            <p>Departure and arrival times chosen around what you have to be present for.</p>
          </article>
          <article>
            <h2>Same-day problem solving</h2>
            <p>Direct access when a delay threatens a meeting, not a general support line.</p>
          </article>
          <article>
            <h2>Preferences remembered</h2>
            <p>Seat, cabin, loyalty accounts and hotel preferences checked before every booking.</p>
          </article>

        </section>

        <section className="content-cta">
          <h2>Discuss your travel</h2>
          <div className="hero-actions">
            <a className="primary-action" href={PHONE_HREF}>
              Discuss your travel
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
