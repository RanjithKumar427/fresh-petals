// Car Decoration (/categories/car-decoration): vehicle flower decoration,
// car gajamala, new-vehicle delivery garlands, wedding cars, two-wheeler
// garlands and vehicle pooja. One source for the category page, the product
// pages and the tests.
//
// Copy rules (as for garlands, src/data/garlandCollections.ts):
//   - Everything is quoted on WhatsApp (src/shared/quoteOnly.ts). No price,
//     flower count, length, preparation time, availability or delivery speed
//     is stated: none is recorded.
//   - Each product says how it is fulfilled. "Delivered" products are garlands
//     or strings handed over ready to tie; "on-site" products are fitted to the
//     vehicle by our team, which we can only offer where we can reach on the
//     day, so it is confirmed per enquiry. Nothing promises on-site work in
//     every service city.
//   - Every photograph is a real job photographed before publication, with
//     registration plates blanked (scripts/car-decoration/). A photograph that
//     shows the style rather than the product as listed is reviewed as
//     "illustrative" in src/data/productPhotos.ts, and the product page labels
//     it as a representative photograph.
import type { Product } from "./productCatalog";

export const CAR_DECORATION_CATEGORY = "Car Decoration";
export const CAR_DECORATION_SLUG = "car-decoration";
export const CAR_DECORATION_PATH = `/categories/${CAR_DECORATION_SLUG}`;

export type CarFulfilment = "delivered" | "on-site";
export type CarDecorationFacts = {
  fulfilment: CarFulfilment;
  /** What it is made for, in words ("Cars", "Bikes and scooters"). */
  vehicle: string;
  /** The picture is an AI-generated concept of the style, not a photograph of our work. */
  concept?: boolean;
};

/** Per product, by slug. A Car Decoration product without an entry fails the catalogue test. */
export const CAR_DECORATION_FACTS: Record<string, CarDecorationFacts> = {
  "new-car-rose-gajamala": { fulfilment: "delivered", vehicle: "Cars and SUVs" },
  "vehicle-pooja-bonnet-posy": { fulfilment: "on-site", vehicle: "Cars, SUVs and vans" },
  "gerbera-rose-ribbon-car-decoration": { fulfilment: "on-site", vehicle: "Cars and SUVs" },
  "red-rose-heart-car-decoration": { fulfilment: "on-site", vehicle: "Cars and SUVs" },
  "gerbera-diagonal-bonnet-sash": { fulfilment: "on-site", vehicle: "Cars and SUVs" },
  "windscreen-flower-border-car-decoration": { fulfilment: "on-site", vehicle: "Cars and SUVs" },
  "wedding-car-centre-line-decoration": { fulfilment: "on-site", vehicle: "Cars and SUVs" },
  "full-car-decoration-marigold-border": { fulfilment: "on-site", vehicle: "Cars, SUVs and MPVs" },
  "red-yellow-rose-bonnet-spray": { fulfilment: "on-site", vehicle: "Cars and SUVs" },
  "bike-scooter-flower-garland": { fulfilment: "delivered", vehicle: "Bikes and scooters", concept: true },
  "white-rose-pearl-wedding-car-decoration": { fulfilment: "on-site", vehicle: "Cars", concept: true },
  "pink-gerbera-posy-ribbon-bows": { fulfilment: "on-site", vehicle: "Cars, SUVs and MPVs" },
  "mixed-posy-ribbon-frame-car-decoration": { fulfilment: "on-site", vehicle: "Cars" },
  "gerbera-crescent-bonnet-spray": { fulfilment: "on-site", vehicle: "Cars, SUVs and MPVs" },
  "white-lily-eucalyptus-bonnet-garland": { fulfilment: "on-site", vehicle: "Cars and SUVs", concept: true },
  "pastel-rose-gypsophila-car-decoration": { fulfilment: "on-site", vehicle: "Cars", concept: true },
  "marigold-rose-bonnet-carpet": { fulfilment: "on-site", vehicle: "Cars, SUVs and MPVs", concept: true },
  "marigold-rose-car-mala": { fulfilment: "delivered", vehicle: "Cars and SUVs", concept: true },
};


/**
 * More photographs of a design: other real jobs in the same style, plates
 * blanked and bystanders blurred like the main photographs. Reviewed byte for
 * byte (sha256 prefix) by scripts/audit/car-decoration.test.mjs. Shown under
 * "More photographs of this style" on the product page.
 */
export type CarGalleryPhoto = { photo: string; sha256: string; alt: string };
export const CAR_DECORATION_GALLERY: Record<string, CarGalleryPhoto[]> = {
  "gerbera-rose-ribbon-car-decoration": [
    { photo: "/images/car-decoration/gerbera-rose-ribbon-car-decoration-2.webp", sha256: "e5dd71375554993c", alt: "The same style in red and orange gerberas on a silver MPV, with ribbons to the roof" },
    { photo: "/images/car-decoration/gerbera-rose-ribbon-car-decoration-3.webp", sha256: "699df039c44cd59c", alt: "A smaller version in pink roses and yellow and red gerberas on a grey SUV" },
  ],
  "gerbera-diagonal-bonnet-sash": [
    { photo: "/images/car-decoration/gerbera-diagonal-bonnet-sash-2.webp", sha256: "a81bb3d5c6288f05", alt: "The sash in yellow gerberas, white daisies and red roses on a red SUV" },
    { photo: "/images/car-decoration/gerbera-diagonal-bonnet-sash-3.webp", sha256: "87d5785c0b8f1bcf", alt: "The sash in orange, yellow and pink flowers on a silver MPV" },
    { photo: "/images/car-decoration/gerbera-diagonal-bonnet-sash-4.webp", sha256: "bdf937e1b8186edd", alt: "A lighter sash of yellow and white flowers across a white SUV" },
  ],
  "red-yellow-rose-bonnet-spray": [
    { photo: "/images/car-decoration/red-yellow-rose-bonnet-spray-2.webp", sha256: "5b1b00c6801b064d", alt: "A round red and pink rose posy on a blue SUV, with ribbons to the roof" },
  ],
  "vehicle-pooja-bonnet-posy": [
    { photo: "/images/car-decoration/vehicle-pooja-bonnet-posy-2.webp", sha256: "dfa8ab29aa533c03", alt: "A small mixed posy with ribbons and bumper bows on a white utility SUV" },
  ],
  "gerbera-crescent-bonnet-spray": [
    { photo: "/images/car-decoration/gerbera-crescent-bonnet-spray-2.webp", sha256: "31e580aaddc222fe", alt: "The crescent in red blooms on a silver sedan, with ribbons to the roof" },
  ],
};

export const isCarDecoration = (product: Pick<Product, "category">) => product.category === CAR_DECORATION_CATEGORY;
export const carDecorationFacts = (slug: string): CarDecorationFacts | undefined => CAR_DECORATION_FACTS[slug];

export const FULFILMENT_COPY: Record<CarFulfilment, { label: string; short: string; detail: string }> = {
  delivered: {
    label: "Delivered, ready to tie",
    short: "Garland delivery",
    detail:
      "We make the garland or strings and deliver them to your address. You or your driver tie them on: delivery does not include fitting them to the vehicle. Tell us the vehicle and where the garland should sit, and we confirm the size when we quote.",
  },
  "on-site": {
    label: "Decorated on site",
    short: "On-site decoration",
    detail:
      "Our team fits the flowers to the vehicle at your home, venue or showroom. On-site work depends on where the vehicle is and the time, so we confirm on WhatsApp whether we can come before anything is booked. If we can't, we tell you, and say whether the garlands can be delivered instead.",
  },
};

/** Shown on every Car Decoration page. Plain safety points, not a legal statement. */
export const VEHICLE_SAFETY: string[] = [
  "Keep the windscreen, rear window, side mirrors, headlamps, indicators and the registration plates clear of flowers.",
  "Nothing should hang over the bonnet edge, the wheels or the exhaust, or loose enough to flap at speed.",
  "Decorated cars are for slow, short drives — a procession, the drive home from a showroom or temple, or a wedding exit — not highway or long trips.",
  "Tie or tape flowers so they come off by hand: no glue, wire or anything that scratches paint, chrome or wraps. Remove the decoration before washing the vehicle.",
  "On a bike or scooter, the garland must not reach the handlebar controls, brakes, wheels, chain or the rider's view. Ride slowly, or remove it before a longer ride.",
  "Remove fresh flowers the same day if you can: wilting petals and wet strings can stain light paint in the sun.",
];

/** What a quote needs. Asked for in the category page draft and listed on product pages. */
export const CAR_ENQUIRY_POINTS: { label: string; detail: string }[] = [
  { label: "The vehicle", detail: "Car, SUV, bike or scooter — the model helps, and its colour if you want the flowers to match." },
  { label: "Delivery or on site", detail: "Whether you want the garlands delivered, or our team to decorate the vehicle where it is." },
  { label: "Date and time", detail: "The pooja, delivery from the showroom, or the wedding time." },
  { label: "Where", detail: "The city and the address or venue. We confirm whether we can deliver or come there on your date." },
  { label: "Flowers and colours", detail: "The style in the photograph, or the colours and flowers you have in mind." },
];

export const CAR_ENQUIRY_DRAFT = [
  "Hi Fresh Petals, I'd like car / vehicle flower decoration.",
  "Vehicle (car, SUV, bike, scooter; model): ",
  "Delivered garlands or on-site decoration: ",
  "Occasion (new vehicle, pooja, wedding): ",
  "Date and time: ",
  "Address or venue: ",
  "Flowers or colours: ",
  "",
  "Please confirm availability and the price.",
].join("\n");

/** The category page's sections, by fulfilment. Products without facts are left out (the test catches them). */
export function carDecorationSections<T extends Pick<Product, "slug">>(products: T[]): { id: string; label: string; note: string | null; products: T[] }[] {
  const order: CarFulfilment[] = ["on-site", "delivered"];
  return order
    .map((fulfilment) => ({
      id: fulfilment === "on-site" ? "decorated-on-site" : "garlands-delivered",
      label: fulfilment === "on-site" ? "Decorated on site" : "Garlands delivered ready to tie",
      note: FULFILMENT_COPY[fulfilment].detail,
      products: products.filter((product) => CAR_DECORATION_FACTS[product.slug]?.fulfilment === fulfilment),
    }))
    .filter((section) => section.products.length > 0);
}
