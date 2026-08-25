import type { Metadata } from "next";
import SiteNav from "../components/SiteNav";
import SiteFooter from "../components/SiteFooter";
import { PHONE_HREF } from "../components/SiteNav";

export const metadata: Metadata = {
  title: "Request a demo | My Travel Royalties",
  description: "We will walk through a live itinerary, show how disruption is handled, and answer questions about policy and reporting.",
};

export default function Page() {
  return (
    <>
      <main className="page-shell">
        <SiteNav />

        <section className="content-hero">
          <p className="eyebrow">For organisations</p>
          <h1>See how it works with your travel.</h1>
          <p className="lead">We will walk through a live itinerary, show how disruption is handled, and answer questions about policy and reporting.</p>
        </section>

        <section className="content-sections">
          <article>
            <h2>30 minutes</h2>
            <p>A working walkthrough, not a slide deck.</p>
          </article>
          <article>
            <h2>Your routes</h2>
            <p>Bring a real trip and we will plan it in front of you.</p>
          </article>
          <article>
            <h2>No commitment</h2>
            <p>No payment is required to see the service.</p>
          </article>

        </section>

        <section className="content-cta">
          <h2>Book a demo call</h2>
          <div className="hero-actions">
            <a className="primary-action" href={PHONE_HREF}>
              Book a demo call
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
