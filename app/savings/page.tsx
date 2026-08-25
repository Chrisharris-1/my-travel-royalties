import type { Metadata } from "next";
import SiteNav from "../components/SiteNav";
import SiteFooter from "../components/SiteFooter";
import { PHONE_HREF } from "../components/SiteNav";

export const metadata: Metadata = {
  title: "Cost savings | My Travel Royalties",
  description: "We evaluate eligible bookable fares across connected inventory, comparing the true cost of the same class and conditions.",
};

export default function Page() {
  return (
    <>
      <main className="page-shell">
        <SiteNav />

        <section className="content-hero">
          <p className="eyebrow">Price assurance</p>
          <h1>Better value is more than a lower number.</h1>
          <p className="lead">We evaluate eligible bookable fares across connected inventory, comparing the true cost of the same class and conditions.</p>
        </section>

        <section className="content-sections">
          <article>
            <h2>Best price</h2>
            <p>The lowest qualified complete cost — not a headline fare that grows at checkout.</p>
          </article>
          <article>
            <h2>Best balance</h2>
            <p>Where value, comfort and protection meet, accounting for baggage, seats and journey time.</p>
          </article>
          <article>
            <h2>Best certainty</h2>
            <p>Maximum flexibility and resilience when the trip cannot afford to move.</p>
          </article>

        </section>

        <p className="content-note">Price Assurance is subject to eligibility and like-for-like comparison terms.</p>

        <section className="content-cta">
          <h2>Compare a trip with us</h2>
          <div className="hero-actions">
            <a className="primary-action" href={PHONE_HREF}>
              Compare a trip with us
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
