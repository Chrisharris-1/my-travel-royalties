"use client";

import { useMemo, useState } from "react";

/** Shape required by LiteAPI POST /flights/prebooks. */
export type PassengerPayload = {
  contact: {
    firstName: string;
    lastName: string;
    email: string;
    phoneCountryCode: string;
    phoneNumber: string;
  };
  passengers: Array<{
    passengerType: 0 | 1 | 2; // 0 adult, 1 child, 2 infant
    firstName: string;
    lastName: string;
    birthday: string;
    gender: "M" | "F";
    nationality: string;
    documentType: string;
    documentNumber: string;
    documentExpiry: string;
    documentIssueCountry: string;
  }>;
};

type Pax = PassengerPayload["passengers"][number];

const LABELS: Record<0 | 1 | 2, string> = {
  0: "Adult",
  1: "Child",
  2: "Infant",
};

function blank(type: 0 | 1 | 2): Pax {
  return {
    passengerType: type,
    firstName: "",
    lastName: "",
    birthday: "",
    gender: "M",
    nationality: "",
    documentType: "passport",
    documentNumber: "",
    documentExpiry: "",
    documentIssueCountry: "",
  };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO2 = /^[A-Za-z]{2}$/;

export default function PassengerForm({
  adults,
  childCount,
  infantCount,
  disabled,
  onSubmit,
}: {
  adults: number;
  /** Named to avoid colliding with React's reserved `children` prop. */
  childCount: number;
  infantCount: number;
  disabled?: boolean;
  onSubmit: (payload: PassengerPayload) => void;
}) {
  const seed = useMemo(() => {
    const list: Pax[] = [];
    for (let i = 0; i < adults; i++) list.push(blank(0));
    for (let i = 0; i < childCount; i++) list.push(blank(1));
    for (let i = 0; i < infantCount; i++) list.push(blank(2));
    return list;
  }, [adults, childCount, infantCount]);

  const [pax, setPax] = useState<Pax[]>(seed);
  const [contact, setContact] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phoneCountryCode: "1",
    phoneNumber: "",
  });
  const [errors, setErrors] = useState<string[]>([]);

  function update(index: number, patch: Partial<Pax>) {
    setPax((prev) =>
      prev.map((p, i) => (i === index ? { ...p, ...patch } : p))
    );
  }

  function validate(): string[] {
    const found: string[] = [];

    if (!contact.firstName.trim() || !contact.lastName.trim()) {
      found.push("Contact first and last name are required.");
    }
    if (!EMAIL.test(contact.email)) {
      found.push("Enter a valid contact email address.");
    }
    if (!/^\d{6,15}$/.test(contact.phoneNumber.replace(/\D/g, ""))) {
      found.push("Enter a valid contact phone number.");
    }

    pax.forEach((p, i) => {
      const who = `${LABELS[p.passengerType]} ${i + 1}`;

      if (!p.firstName.trim() || !p.lastName.trim()) {
        found.push(`${who}: name is required, exactly as printed on the passport.`);
      }
      if (!p.birthday) {
        found.push(`${who}: date of birth is required.`);
      }
      if (!ISO2.test(p.nationality)) {
        found.push(`${who}: nationality must be a 2-letter country code (e.g. US).`);
      }
      if (!p.documentNumber.trim()) {
        found.push(`${who}: passport or ID number is required.`);
      }
      if (!p.documentExpiry) {
        found.push(`${who}: document expiry date is required.`);
      } else if (p.documentExpiry <= new Date().toISOString().slice(0, 10)) {
        found.push(`${who}: travel document has expired.`);
      }
      if (!ISO2.test(p.documentIssueCountry)) {
        found.push(`${who}: issuing country must be a 2-letter code.`);
      }
    });

    return found;
  }

  function submit() {
    const found = validate();
    setErrors(found);
    if (found.length) {
      document
        .getElementById("passenger-errors")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    onSubmit({
      contact: {
        ...contact,
        phoneNumber: contact.phoneNumber.replace(/\D/g, ""),
      },
      passengers: pax.map((p) => ({
        ...p,
        nationality: p.nationality.toUpperCase(),
        documentIssueCountry: p.documentIssueCountry.toUpperCase(),
      })),
    });
  }

  return (
    <article className="passenger-card">
      <h2>Traveller details</h2>
      <p className="muted">
        Names must match the passport or government ID exactly. Airlines charge
        to correct mismatched names after ticketing.
      </p>

      <fieldset disabled={disabled}>
        <legend>Contact</legend>
        <div className="pax-grid">
          <div className="field">
            <label htmlFor="c-first">First name</label>
            <input
              id="c-first"
              value={contact.firstName}
              onChange={(e) =>
                setContact({ ...contact, firstName: e.target.value })
              }
            />
          </div>
          <div className="field">
            <label htmlFor="c-last">Last name</label>
            <input
              id="c-last"
              value={contact.lastName}
              onChange={(e) =>
                setContact({ ...contact, lastName: e.target.value })
              }
            />
          </div>
          <div className="field">
            <label htmlFor="c-email">Email</label>
            <input
              id="c-email"
              type="email"
              value={contact.email}
              onChange={(e) =>
                setContact({ ...contact, email: e.target.value })
              }
            />
          </div>
          <div className="field">
            <label htmlFor="c-cc">Country code</label>
            <input
              id="c-cc"
              inputMode="numeric"
              value={contact.phoneCountryCode}
              onChange={(e) =>
                setContact({ ...contact, phoneCountryCode: e.target.value })
              }
            />
          </div>
          <div className="field">
            <label htmlFor="c-phone">Phone</label>
            <input
              id="c-phone"
              inputMode="tel"
              value={contact.phoneNumber}
              onChange={(e) =>
                setContact({ ...contact, phoneNumber: e.target.value })
              }
            />
          </div>
        </div>
      </fieldset>

      {pax.map((p, i) => (
        <fieldset key={i} disabled={disabled}>
          <legend>
            {LABELS[p.passengerType]}{" "}
            {pax.filter((q) => q.passengerType === p.passengerType).length > 1
              ? pax
                  .slice(0, i + 1)
                  .filter((q) => q.passengerType === p.passengerType).length
              : ""}
          </legend>

          <div className="pax-grid">
            <div className="field">
              <label htmlFor={`p-${i}-first`}>First name</label>
              <input
                id={`p-${i}-first`}
                value={p.firstName}
                onChange={(e) => update(i, { firstName: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor={`p-${i}-last`}>Last name</label>
              <input
                id={`p-${i}-last`}
                value={p.lastName}
                onChange={(e) => update(i, { lastName: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor={`p-${i}-dob`}>Date of birth</label>
              <input
                id={`p-${i}-dob`}
                type="date"
                max={new Date().toISOString().slice(0, 10)}
                value={p.birthday}
                onChange={(e) => update(i, { birthday: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor={`p-${i}-gender`}>Gender</label>
              <select
                id={`p-${i}-gender`}
                value={p.gender}
                onChange={(e) =>
                  update(i, { gender: e.target.value as "M" | "F" })
                }
              >
                <option value="M">Male</option>
                <option value="F">Female</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor={`p-${i}-nat`}>Nationality</label>
              <input
                id={`p-${i}-nat`}
                maxLength={2}
                placeholder="US"
                value={p.nationality}
                onChange={(e) => update(i, { nationality: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor={`p-${i}-doctype`}>Document</label>
              <select
                id={`p-${i}-doctype`}
                value={p.documentType}
                onChange={(e) => update(i, { documentType: e.target.value })}
              >
                <option value="passport">Passport</option>
                <option value="id_card">National ID</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor={`p-${i}-docnum`}>Document number</label>
              <input
                id={`p-${i}-docnum`}
                value={p.documentNumber}
                onChange={(e) => update(i, { documentNumber: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor={`p-${i}-docexp`}>Expires</label>
              <input
                id={`p-${i}-docexp`}
                type="date"
                min={new Date().toISOString().slice(0, 10)}
                value={p.documentExpiry}
                onChange={(e) => update(i, { documentExpiry: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor={`p-${i}-issue`}>Issued by</label>
              <input
                id={`p-${i}-issue`}
                maxLength={2}
                placeholder="US"
                value={p.documentIssueCountry}
                onChange={(e) =>
                  update(i, { documentIssueCountry: e.target.value })
                }
              />
            </div>
          </div>
        </fieldset>
      ))}

      {errors.length > 0 && (
        <div className="alert alert-danger" id="passenger-errors" role="alert">
          <strong>Please fix the following:</strong>
          <ul>
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      <button
        type="button"
        className="primary-action full"
        onClick={submit}
        disabled={disabled}
      >
        Continue to payment
      </button>
    </article>
  );
}
