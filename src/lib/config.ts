// Business details in one place. The ordering site is "Layered by Cakes by Emily";
// the business itself (and its Instagram) is Cakes by Emily.

export const BUSINESS = {
  name: "Layered by Cakes by Emily",
  shortName: "Layered",
  business: "Cakes by Emily",
  instagram: "_cakes_by_emily_",
  /** The public area name. The real address is only ever sent after payment (PICKUP_DETAILS). */
  suburb: "Camden",
  tagline: "Custom celebration cakes, made in Camden",
  /** Shown in pickup emails only. Emily sets the real text in PICKUP_DETAILS. */
  pickupDetailsPlaceholder: "[Emily to add pickup address and parking note]",
  /** Shown wherever pickup is mentioned before an order is paid. */
  pickupPublicNote: "Pickup in Camden. The exact address is sent once your order is confirmed.",
} as const;

export function siteUrl(fallbackOrigin?: string): string {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  if (fallbackOrigin) return fallbackOrigin.replace(/\/$/, "");
  return "http://localhost:3000";
}
