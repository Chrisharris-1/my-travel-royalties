import type { Metadata } from "next";
import SiteNav from "../components/SiteNav";
import SiteFooter from "../components/SiteFooter";
import { PHONE_HREF } from "../components/SiteNav";

export const metadata: Metadata = {
  title: "Senior travel | My Travel Royalties",
  description: "Mobility assistance, sensible connection times, and one named person who already knows the plan.",
};

export default function Page() {
  return (
    <>
      <main className="page-shell">
        <SiteNav />

        <section className="content-hero">
          <p className="eyebrow">Travel with support</p>
          <h1>Travel that accounts for how you actually want to move.</h1>
          <p className="lead">Mobility assistance, sensible connection times, and one named person who already knows the plan.</p>
        </section>

        <section className="content-sections">
          <article>
            <h2>Realistic connections</h2>
            <p>We build in the time that airline minimums do not, so a tight transfer never becomes the problem.</p>
          </article>
          <article>
            <h2>Assistance arranged</h2>
            <p>Wheelchair and mobility support requested with the carrier and reconfirmed before departure.</p>
          </article>
          <article>
            <h2>Family kept informed</h2>
            <p>With your permission, we update whoever should know if plans change.</p>
          </article>

        </section>

        <section className="content-cta">
          <h2>Plan a journey</h2>
          <div className="hero-actions">
            <a className="primary-action" href={PHONE_HREF}>
              Plan a journey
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
