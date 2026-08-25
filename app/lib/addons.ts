import type { BookingAddon } from "./liteapi";

/**
 * Server-side add-on catalogue.
 *
 * WHY THIS FILE EXISTS
 * --------------------
 * `POST /rates/prebook` accepts `addons[].value` from the caller and adds it
 * straight to the billed total. Nothing upstream validates that number against
 * a real product price. If the browser were allowed to supply it, a customer
 * could attach an eSIM at $0.00 — or, worse, a hostile caller could attach a
 * negative value and discount the room.
 *
 * So the client only ever sends an add-on *id*. Price, package id and
 * currency are resolved here, server-side, and the client's number (if any)
 * is discarded.
 *
 * KNOWN GAP
 * ---------
 * LiteAPI's add-on documentation is not currently reachable and there is no
 * catalogue endpoint exposed on the account, so `packageId` values below are
 * placeholders. Confirm them in the LiteAPI dashboard (or with support) before
 * enabling add-ons in production — an incorrect package id will either fail at
 * prebook or provision the wrong product.
 *
 * `enabled: false` keeps every item out of the UI until that is done.
 */

export type AddonOption = {
  id: string;
  addon: "uber" | "esimply";
  label: string;
  description: string;
  price: number;
  currency: string;
  /** Confirm against the LiteAPI dashboard before enabling. */
  packageId?: number;
  /** Requires destination country code (ISO-2). */
  needsDestination: boolean;
  /** Requires the stay dates. */
  needsDates: boolean;
  enabled: boolean;
};

export const ADDON_CATALOGUE: AddonOption[] = [
  {
    id: "esim-1gb-7d",
    addon: "esimply",
    label: "eSIM · 1 GB, 7 days",
    description:
      "Data the moment you land — no roaming charges, no queuing for a local SIM.",
    price: 9.0,
    currency: "USD",
    packageId: undefined,
    needsDestination: true,
    needsDates: true,
    enabled: false,
  },
  {
    id: "esim-3gb-15d",
    addon: "esimply",
    label: "eSIM · 3 GB, 15 days",
    description: "For longer stays or anyone working while they travel.",
    price: 19.0,
    currency: "USD",
    packageId: undefined,
    needsDestination: true,
    needsDates: true,
    enabled: false,
  },
  {
    id: "uber-airport-transfer",
    addon: "uber",
    label: "Uber airport transfer",
    description: "Prepaid ride between the airport and your hotel.",
    price: 45.0,
    currency: "USD",
    packageId: undefined,
    needsDestination: true,
    needsDates: false,
    enabled: false,
  },
];

export function listAddons(): AddonOption[] {
  return ADDON_CATALOGUE.filter((a) => a.enabled);
}

export function findAddon(id: string): AddonOption | null {
  return ADDON_CATALOGUE.find((a) => a.id === id && a.enabled) ?? null;
}

/**
 * Resolves client-supplied add-on ids into the payload LiteAPI expects.
 * Unknown or disabled ids are dropped silently rather than erroring — a stale
 * id from a cached page should not block a booking.
 */
export function resolveAddons(
  ids: string[],
  context: { destinationCode?: string; startDate?: string; endDate?: string }
): { addons: BookingAddon[]; total: number; skipped: string[] } {
  const addons: BookingAddon[] = [];
  const skipped: string[] = [];
  let total = 0;

  for (const id of ids.slice(0, 5)) {
    const option = findAddon(id);
    if (!option) {
      skipped.push(id);
      continue;
    }

    // Never attach an add-on whose required context is missing — it would be
    // billed without being provisionable.
    if (option.needsDestination && !context.destinationCode) {
      skipped.push(id);
      continue;
    }
    if (option.needsDates && (!context.startDate || !context.endDate)) {
      skipped.push(id);
      continue;
    }

    const details: BookingAddon["addonDetails"] = {};
    if (option.packageId !== undefined) details.package_id = option.packageId;
    if (option.needsDestination) details.destination_code = context.destinationCode;
    if (option.needsDates) {
      details.start_date = context.startDate;
      details.end_date = context.endDate;
    }

    addons.push({
      addon: option.addon,
      value: option.price, // server-side price, always
      currency: option.currency,
      addonDetails: details,
    });

    total += option.price;
  }

  return { addons, total, skipped };
}
