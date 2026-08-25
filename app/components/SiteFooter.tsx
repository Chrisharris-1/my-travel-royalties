import Link from "next/link";
import { PHONE_DISPLAY, PHONE_HREF, EMAIL } from "./SiteNav";

const COLUMNS: Array<{ title: string; links: Array<[string, string]> }> = [
  {
    title: "Book",
    links: [
      ["Flights", "/flights"],
      ["Hotels", "/hotels"],
      ["Tours & cruises", "/tours-cruises"],
      ["Manage booking", "/manage-booking"],
    ],
  },
  {
    title: "How we work",
    links: [
      ["How it works", "/how-it-works"],
      ["Cost savings", "/savings"],
      ["Claims & recovery", "/disruption-support"],
      ["Rights & government data", "/passenger-rights"],
    ],
  },
  {
    title: "Who we serve",
    links: [
      ["Membership", "/membership"],
      ["Business travel", "/business-travel"],
      ["Corporate travel", "/corporate"],
      ["Senior travel", "/senior-travel"],
      ["Request a demo", "/request-demo"],
    ],
  },
];

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-top">
        <div className="footer-brand">
          <span className="brand"><span>MTR</span></span>
          <p>
            Your personal travel office — planning, protecting and perfecting
            every journey.
          </p>
          <p className="footer-contact">
            <a href={PHONE_HREF}>{PHONE_DISPLAY}</a>
            <br />
            <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
          </p>
        </div>

        {COLUMNS.map((col) => (
          <div className="footer-col" key={col.title}>
            <h3>{col.title}</h3>
            <ul>
              {col.links.map(([label, href]) => (
                <li key={href}>
                  <Link href={href}>{label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} My Travel Royalties</span>
        <div className="footer-legal">
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/accessibility">Accessibility</Link>
        </div>
      </div>
    </footer>
  );
}
