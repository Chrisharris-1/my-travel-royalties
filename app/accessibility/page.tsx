import type { Metadata } from "next";
import SiteNav from "../components/SiteNav";
import SiteFooter from "../components/SiteFooter";

export const metadata: Metadata = {
  title: "Accessibility | My Travel Royalties",
  description: "Accessibility for My Travel Royalties.",
};

/**
 * PLACEHOLDER — REPLACE BEFORE THIS ROUTE SERVES PUBLIC TRAFFIC.
 *
 * This page exists so the URL does not 404, and so the footer link resolves.
 * The content below is NOT a Accessibility statement. Paste your reviewed text in place
 * of the notice block.
 */
export default function Page() {
  return (
    <>
      <main className="page-shell">
        <SiteNav />

        <section className="content-hero">
          <p className="eyebrow">Legal</p>
          <h1>Accessibility statement</h1>
        </section>

        <div className="alert alert-warning" role="note">
          <strong>This policy is being finalised.</strong>
          <p>
            Our accessibility statement is currently being reviewed. For any question about it
            in the meantime, contact us at{" "}
            <a href="mailto:contact@mytravelroyalties.com">
              contact@mytravelroyalties.com
            </a>{" "}
            or call (888) 398-2677 and we will respond directly.
          </p>
        </div>

        <section className="content-sections">
          <article>
            <h2>Contacting us</h2>
            <p>
              My Travel Royalties · contact@mytravelroyalties.com · (888)
              398-2677 · New York, Pennsylvania, California and Delaware.
            </p>
          </article>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
