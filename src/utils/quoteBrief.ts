// The short quote brief for bouquets and lilies: the two things a florist
// needs before quoting, besides the design and the recipient city (which the
// enquiry gate adds, src/utils/productEnquiry.ts). Asked as a preferred date
// and a locality or pincode only: no recipient name, phone number or full
// address for a first quote. These values go into the WhatsApp draft and
// nowhere else (never into analytics).

/** Products whose quick enquiry carries the quote brief. */
export const hasQuoteBrief = (category: string | undefined | null): boolean => /^(bouquets|lilies)$/i.test(category ?? "");

export const QUOTE_BRIEF_DATE_LABEL = "Preferred delivery date";
export const QUOTE_BRIEF_AREA_LABEL = "Locality or pincode";
/** On-site Car Decoration (fitted where the vehicle is): the same two
 * questions, worded for a visit. */
export const ONSITE_BRIEF_DATE_LABEL = "Decoration date";
export const ONSITE_BRIEF_AREA_LABEL = "Locality or venue";

/** "2026-12-05" → "Sat 5 Dec 2026"; anything else → "". */
export function briefDate(value: string | undefined | null): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!match) return "";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(date.getTime()) || date.getUTCDate() !== Number(match[3])) return "";
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date).replace(/,/g, "");
}

/** A locality or pincode as typed, on one line, at most 60 characters. */
export function briefArea(value: string | undefined | null): string {
  return (value ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
}

/**
 * The brief's two draft lines. A value the buyer has not given yet stays as a
 * labelled blank line they can complete in WhatsApp.
 */
export function quoteBriefLines({ date, area, onSite = false }: { date?: string | null; area?: string | null; onSite?: boolean } = {}): string[] {
  const [dateLabel, areaLabel] = onSite ? [ONSITE_BRIEF_DATE_LABEL, ONSITE_BRIEF_AREA_LABEL] : [QUOTE_BRIEF_DATE_LABEL, QUOTE_BRIEF_AREA_LABEL];
  return [`${dateLabel}: ${briefDate(date)}`, `${areaLabel}: ${briefArea(area)}`];
}

/** Today in India as YYYY-MM-DD (the earliest date the date field offers). */
export function todayInIndia(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
