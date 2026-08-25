import Link from "next/link";

export const PHONE_DISPLAY = "(888) 398-2677";
export const PHONE_HREF = "tel:+18883982677";
export const EMAIL = "contact@mytravelroyalties.com";

export default function SiteNav() {
  return (
    <nav className="topbar">
      <Link className="brand" href="/" aria-label="My Travel Royalties home">
        <span>MTR</span>
      </Link>
      <div className="nav-actions">
        <Link className="nav-link" href="/flights">Flights</Link>
        <Link className="nav-link" href="/hotels">Hotels</Link>
        <Link className="nav-link" href="/tours-cruises">Tours &amp; cruises</Link>
        <Link className="nav-link" href="/manage-booking">Manage booking</Link>
        <Link className="nav-link" href="/membership">Membership</Link>
        <a className="nav-link" href={PHONE_HREF}>{PHONE_DISPLAY}</a>
      </div>
    </nav>
  );
}
