import type { Metadata } from "next";
import SiteNav from "../components/SiteNav";
import SiteFooter from "../components/SiteFooter";

export const metadata: Metadata = {
  title: "Corporate travel | My Travel Royalties",
  description: "Coverage for a whole team, with consistent policy and one point of accountability.",
};

export default function Page() {
  return (
    <>
      <main className="page-shell">
        <SiteNav />

        <section className="content-hero">
          <p className="eyebrow">For teams</p>
          <h1>Managed travel without the managed-travel bureaucracy.</h1>
          <p className="lead">Coverage for a whole team, with consistent policy and one point of accountability.</p>
        </section>

        <section className="content-sections">
          <article>
            <h2>Policy that holds</h2>
            <p>Travel policy applied at booking rather than argued about at expense time.</p>
          </article>
          <article>
            <h2>Duty of care</h2>
            <p>We know where your people are and can reach them when something changes.</p>
          </article>
          <article>
            <h2>Consolidated reporting</h2>
            <p>Spend and booking activity in one place.</p>
          </article>

        </section>

        <section className="content-cta">
          <h2>Request a demo</h2>
          <div className="hero-actions">
            <a className="primary-action" href={"/request-demo"}>
              Request a demo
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
