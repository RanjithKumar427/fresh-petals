// WhatsApp drafts for the city pages. They go to the one business number and
// state no price, fee or delivery time: the draft asks for them. The general
// city enquiry (not about a product) names the page's city and works without
// scripts; a product draft carries no city until the customer chooses one.
import { whatsappLink } from "../config/storefront";
import { QUOTE_ONLY_CLOSING } from "../shared/quoteOnly";
import { quoteBriefLines } from "./quoteBrief";
import { fittingEnquiryLines, isOnSiteFitting } from "./fittingEnquiry";

/** A general enquiry for one city (the directory and the hub's own button). */
export function cityEnquiryHref(cityName: string, deliveryDetail = "Delivery address"): string {
  return whatsappLink(
    ["Hi Fresh Petals, I'd like to send flowers.", `Recipient city: ${cityName}`, "What I'm looking for (bouquet / garland / pooja flowers): ", "Date: ", `${deliveryDetail}: `, "", "Please confirm availability, the price and the delivery details."].join("\n")
  );
}

/** An express-delivery enquiry from the Bengaluru hub. */
export function bengaluruExpressEnquiryHref(): string {
  return whatsappLink([
    "Hi Fresh Petals, is 2-hour flower delivery available for this order?",
    "Recipient city: Bengaluru",
    "Flower or product: ",
    "Delivery locality or pincode: ",
    "Needed by: ",
    "",
    "Please confirm availability, delivery timing and the total price.",
  ].join("\n"));
}

/** A pre-order pickup enquiry from the Bengaluru hub. */
export function bengaluruPickupEnquiryHref(): string {
  return whatsappLink([
    "Hi Fresh Petals, I'd like to pre-order flowers for pickup at KR Market, Bengaluru.",
    "Flower or design: ",
    "Preferred pickup date and time: ",
    "",
    "Please confirm availability, the total price and collection details.",
  ].join("\n"));
}

/**
 * The draft for an enquiry about one catalogue product, without a recipient
 * city: product enquiries name only the city the customer chose, added when
 * the link is used (src/utils/productEnquiry.ts). Quote-only products carry no amount.
 */
export function productEnquiryDraft({ name, url, quoteOnly, priceLabel, quantityLine = "Quantity: 1", brief = false, slug }: { name: string; url: string; quoteOnly: boolean; priceLabel: string; quantityLine?: string; brief?: boolean; slug?: string }): string {
  // On-site Car Decoration: the fitting enquiry (src/utils/fittingEnquiry.ts).
  if (isOnSiteFitting(slug)) return fittingEnquiryLines({ name, url }).join("\n");
  // Bouquets and lilies (src/utils/quoteBrief.ts): a preferred date and a locality or pincode, to complete in WhatsApp.
  const when = brief ? quoteBriefLines() : ["Date: "];
  const lines = quoteOnly
    ? [`Hi Fresh Petals, I'd like to enquire about ${name}.`, quantityLine, `Link: ${url}`, ...when, "", QUOTE_ONLY_CLOSING]
    : [`Hi Fresh Petals, I'd like to order ${name}.`, `Price shown: ${priceLabel}`, quantityLine, `Link: ${url}`, ...when, "", "Please confirm availability, the final price and the delivery details."];
  return lines.join("\n");
}
