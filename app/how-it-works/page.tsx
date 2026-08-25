import type { Metadata } from "next";
import SiteNav from "../components/SiteNav";
import SiteFooter from "../components/SiteFooter";
import { PHONE_HREF } from "../components/SiteNav";

export const metadata: Metadata = {
  title: "How it works | My Travel Royalties",
  description: "Your Travel Relationship Manager plans the journey, watches it while you travel, and stays with it until every last detail is settled.",
};

export default function Page() {
  return (
    <>
      <main className="page-shell">
        <SiteNav />

        <section className="content-hero">
          <p className="eyebrow">Our process</p>
          <h1>One accountable team, from idea to arrival home.</h1>
          <p className="lead">Your Travel Relationship Manager plans the journey, watches it while you travel, and stays with it until every last detail is settled.</p>
        </section>

        <section className="content-sections">
          <article>
            <h2>Plan</h2>
            <p>You tell us how you travel — pace, preferences, the connection you will not take. Your TRM builds the itinerary around that, not around whatever loads first.</p>
          </article>
          <article>
            <h2>Reserve</h2>
            <p>We compare eligible fares on a like-for-like basis, including baggage, flexibility and connection risk, then hold and confirm the booking.</p>
          </article>
          <article>
            <h2>Watch</h2>
            <p>Our operations desk monitors schedules, weather and supplier changes for the length of your trip.</p>
          </article>
          <article>
            <h2>Recover</h2>
            <p>When plans move, we prepare the alternative and coordinate rebooking, rooms and transport — then pursue any eligible refund or compensation to resolution.</p>
          </article>

        </section>

        <section className="content-cta">
          <h2>Talk to a membership advisor</h2>
          <div className="hero-actions">
            <a className="primary-action" href={PHONE_HREF}>
              Talk to a membership advisor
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
