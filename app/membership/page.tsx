import type { Metadata } from "next";
import SiteNav from "../components/SiteNav";
import SiteFooter from "../components/SiteFooter";
import { PHONE_HREF } from "../components/SiteNav";

export const metadata: Metadata = {
  title: "Membership | My Travel Royalties",
  description: "No tiers and no handoffs between anonymous agents. Every member gets one named Travel Relationship Manager with direct access.",
};

export default function Page() {
  return (
    <>
      <main className="page-shell">
        <SiteNav />

        <section className="content-hero">
          <p className="eyebrow">One complete membership</p>
          <h1>Your personal advisor — for travel.</h1>
          <p className="lead">No tiers and no handoffs between anonymous agents. Every member gets one named Travel Relationship Manager with direct access.</p>
        </section>

        <section className="content-sections">
          <article>
            <h2>One named TRM</h2>
            <p>The same person, who knows your details, preferences and travel history.</p>
          </article>
          <article>
            <h2>Direct access</h2>
            <p>WhatsApp, phone and email, with continuity support around the clock.</p>
          </article>
          <article>
            <h2>Door to door</h2>
            <p>Planning, reservations, monitoring, disruption handling and recovery.</p>
          </article>

        </section>

        <section className="content-cta">
          <h2>Speak to a membership advisor</h2>
          <div className="hero-actions">
            <a className="primary-action" href={PHONE_HREF}>
              Speak to a membership advisor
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
