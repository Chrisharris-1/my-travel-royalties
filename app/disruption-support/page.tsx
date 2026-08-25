import type { Metadata } from "next";
import SiteNav from "../components/SiteNav";
import SiteFooter from "../components/SiteFooter";
import { PHONE_HREF } from "../components/SiteNav";

export const metadata: Metadata = {
  title: "Claims & recovery | My Travel Royalties",
  description: "Delays, cancellations and downgrades are handled by a team that knows your itinerary — not a queue that has never seen it.",
};

export default function Page() {
  return (
    <>
      <main className="page-shell">
        <SiteNav />

        <section className="content-hero">
          <p className="eyebrow">Protection</p>
          <h1>When travel goes wrong, someone is already working on it.</h1>
          <p className="lead">Delays, cancellations and downgrades are handled by a team that knows your itinerary — not a queue that has never seen it.</p>
        </section>

        <section className="content-sections">
          <article>
            <h2>Immediate rebooking</h2>
            <p>We prepare the best alternative and coordinate rooms, meals and ground transport where they apply.</p>
          </article>
          <article>
            <h2>Eligible recovery</h2>
            <p>We identify refunds, reimbursements, credits and compensation you may be entitled to, and pursue each case.</p>
          </article>
          <article>
            <h2>Documented throughout</h2>
            <p>Every interaction is recorded, which is what makes a claim straightforward months later.</p>
          </article>

        </section>

        <p className="content-note">Refunds, reimbursements and compensation depend on the itinerary, applicable law, supplier terms and individual eligibility. No outcome is guaranteed.</p>

        <section className="content-cta">
          <h2>Report a disruption</h2>
          <div className="hero-actions">
            <a className="primary-action" href={PHONE_HREF}>
              Report a disruption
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
