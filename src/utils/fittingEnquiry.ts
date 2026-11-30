// On-site Car Decoration: designs our team fits to the vehicle where it is
// (src/data/carDecoration.ts, fulfilment "on-site"). They are not delivered
// and never go in the basket; each has one WhatsApp fitting enquiry instead.
// The recipient city is required (the enquiry gate, src/utils/productEnquiry.ts,
// adds its line and blocks the message until one is chosen); the decoration
// date and the locality or venue are optional and left as labelled lines to
// complete in WhatsApp when not given. The basket page's script keeps its own
// copy of these lines (src/scripts/inline/cart.js, fittingDraft), checked
// against this one by scripts/audit/car-decoration.test.mjs.
import { carDecorationFacts } from "../data/carDecoration";
import { quoteBriefLines } from "./quoteBrief";

/** Whether a design is fitted on site (and so has a fitting enquiry, not a basket). */
export const isOnSiteFitting = (slug: string | undefined | null): boolean => Boolean(slug) && carDecorationFacts(slug!)?.fulfilment === "on-site";

export const FITTING_ENQUIRY_LABEL = "Request a fitting quote";
export const FITTING_CLOSING = "Please confirm whether your team can come on that date, and the price.";

/** The fitting enquiry's draft, without the city line (the gate writes it). */
export function fittingEnquiryLines({ name, url, date, area, confirmLine }: { name: string; url: string; date?: string | null; area?: string | null; confirmLine?: string | null }): string[] {
  return [
    `Hi Fresh Petals, I'd like ${name} fitted to my vehicle on site.`,
    `Link: ${url}`,
    ...quoteBriefLines({ date, area, onSite: true }),
    "Vehicle (model and colour): ",
    ...(confirmLine ? [confirmLine] : []),
    "",
    FITTING_CLOSING,
  ];
}
