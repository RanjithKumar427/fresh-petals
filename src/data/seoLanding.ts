// Search-landing copy for the pages that answer distinct flower searches.
// One entry per search intent, mapped to an existing page. These pages are
// national: the homepage is the brand and coverage destination, and a search
// that names a city belongs to that city's page (/locations/<city>,
// src/data/cityHubs.ts) where one is published. No neighbourhood or keyword
// doorway pages.
//
// Every claim here is either a verified fact about how ordering works
// (cart → WhatsApp; availability, final price, slot and fee confirmed there
// before payment; no payment taken on the website — see cart.astro) or is
// computed at build time from the catalogue and the database prices the
// page itself shows (product counts, lowest "From ₹" price). Coverage is the
// owner-confirmed city list (src/data/serviceCities.ts). No delivery speed,
// guarantees, fee, rating or discount claims unless confirmed.
import { COVERAGE_SENTENCE, serviceCityCount } from "./serviceCities";

export type LandingLink = { href: string; label: string };
export type LandingFaq = { question: string; answer: string };

export type LandingContent = {
  /** <title> — primary query first, brand last, ~60 chars. */
  title: string;
  /** Meta description — ~150 chars, what the page genuinely offers. */
  description: string;
  h1: string;
  /** Visible intro paragraphs under the page's H1. */
  intro: string[];
  faqs: LandingFaq[];
  links: LandingLink[];
};

const ORDERING_FAQ: LandingFaq = {
  question: "How does ordering work?",
  answer:
    "Add flowers to your cart and send it to us on WhatsApp. We confirm availability, the final price, your delivery date, slot and fee there before you pay. No payment is taken on this website.",
};

// Delivery coverage, as confirmed by the owner: the cities in the registry.
// The count is derived. No fee, time window or every-address claim is made.
const CITY_COUNT = serviceCityCount();
export const AREA_FAQ: LandingFaq = {
  question: "Which cities do you deliver to?",
  answer: `We take orders for ${CITY_COUNT} cities across India; the full list is on the delivery cities page. Tell us the recipient city, the address and the date on WhatsApp: we confirm whether we can deliver there on that date, and the final total including delivery, before you pay.`,
};

/**
 * Five homepage FAQs — each answer restates the published policy pages
 * (/shipping, /refunds, /terms, /faqs); nothing beyond them. Same-day
 * delivery is described as the FAQ page does (not confirmed), not as the
 * shipping page's slot list (see docs/occasion-journeys.md, open decisions).
 */
export const HOME_FAQS: (LandingFaq & { link?: LandingLink })[] = [
  AREA_FAQ,
  {
    question: "Can you deliver on a particular date — or today?",
    answer:
      "Tell us your date, preferred time and locality on WhatsApp. We confirm availability and delivery timing before accepting your order. For eligible Bengaluru orders you can also check 2-hour delivery; that timing is confirmed on WhatsApp too.",
    link: { href: "/locations/bengaluru#two-hour-delivery", label: "Bengaluru 2-hour delivery (eligible orders)" },
  },
  {
    question: "How much is delivery?",
    answer:
      "It depends on the city, the address, the order size and the timing. Delivery charges are confirmed on WhatsApp before you pay; where the basket can estimate a charge for a pincode it says so, and otherwise it tells you the charge will be confirmed.",
  },
  {
    question: "What if a flower isn't available?",
    answer:
      "Flowers vary naturally in shade, size and bloom stage. If a flower in your bouquet isn't available, we tell you before you pay and suggest an alternative — or you can cancel.",
  },
  {
    question: "How do I pay?",
    answer:
      "Nothing is paid on this website. We agree the complete quote and payment arrangements on WhatsApp before accepting your order, then share payment details. We never ask for OTPs or banking passwords.",
  },
];

export const HOME_LANDING: LandingContent = {
  title: "Flower Delivery Across India | Bouquets & Garlands | Fresh Petals",
  description: "Browse bouquets, wedding garlands, pooja flowers and gifts. Check Bengaluru 2-hour availability or ask about delivery to your city on WhatsApp.",
  h1: "Flower Delivery Across India",
  intro: [
    `Choose bouquets, wedding garlands and pooja flowers for delivery across our ${CITY_COUNT} service cities. Share the recipient city and date; we confirm availability, price and delivery details on WhatsApp.`,
    "Add what you like to your basket and send it to us. No payment is taken on this website.",
  ],
  faqs: [ORDERING_FAQ, AREA_FAQ],
  links: [
    { href: "/categories/all-flowers", label: "All flowers" },
    { href: "/categories/bouquets", label: "Flower bouquets" },
    { href: "/categories/bouquets#roses", label: "Rose bouquets" },
    { href: "/categories/bouquets#lilies", label: "Lily bouquets" },
    { href: "/occasions/birthday", label: "Birthday flowers" },
    { href: "/occasions/anniversary", label: "Anniversary flowers" },
    { href: "/categories/garlands", label: "Wedding garlands" },
    { href: "/categories/pooja-flowers", label: "Pooja flowers" },
    { href: "/locations", label: "Delivery cities" },
    { href: "/guides", label: "Guides to choosing flowers" },
    { href: "/custom-orders", label: "Custom orders" },
  ],
};

export const CATEGORY_LANDING: Record<string, LandingContent> = {
  bouquets: {
    title: "Flower Bouquet Delivery | Rose, Lily & Mixed Bouquets | Fresh Petals",
    description:
      `Rose, lily and mixed-flower bouquets for delivery in ${CITY_COUNT} cities across India, wrapped or in a vase, box or basket as each design records. Price for your date on WhatsApp.`,
    h1: "Flower bouquets for delivery",
    intro: [
      "Order a flower bouquet for a birthday, anniversary or thank-you. Browse roses, lilies and mixed flowers, from hand-tied bouquets to arrangements in a vase, box or basket.",
      "Prices are confirmed on WhatsApp: choose the recipient city, enquire about a bouquet with your date and locality or pincode, and we confirm the flowers available that day, delivery timing and the final total before you pay.",
    ],
    faqs: [
      {
        question: "Can I change the flowers or colours in a bouquet?",
        answer:
          "Yes. Mention the change when you send your cart on WhatsApp. Flowers depend on what is fresh that day, so we confirm any substitutions and the final price with you before you pay.",
      },
      {
        question: "Roses, lilies or mixed flowers: how do I choose?",
        answer:
          "Roses give one clear colour, so choose them when the colour carries the message. Lilies are fewer, larger flowers and suit a quieter, more formal gift. Mixed bouquets are the brightest and the most informal. Each section above lists the flowers in every design.",
      },
      {
        question: "How do I get a price for a particular date?",
        answer:
          "Add the bouquets you like to your basket with the delivery date, or tap Enquire on WhatsApp on any design. We reply with the price and whether those flowers are available for that date. Nothing is charged on this website.",
      },
      AREA_FAQ,
    ],
    links: [
      { href: "/categories/all-flowers", label: "All flowers (the full catalogue)" },
      { href: "/categories/sunflower", label: "Sunflower designs" },
      { href: "/categories/bouquets-with-vases", label: "Bouquets with a vase" },
      { href: "/guides/choosing-a-flower-bouquet", label: "How to choose a bouquet" },
      { href: "/occasions/birthday", label: "Birthday flowers" },
      { href: "/occasions/anniversary", label: "Anniversary flowers" },
      { href: "/guides/sending-flowers-to-another-city", label: "Sending to another city" },
      { href: "/custom-orders", label: "Custom orders" },
    ],
  },

  "all-flowers": {
    title: "Fresh Flowers Online | Bouquets, Vases, Boxes & Stems | Fresh Petals",
    description: `Order fresh flowers online for delivery in ${CITY_COUNT} cities across India: hand-tied bouquets, vase arrangements, flower boxes, baskets and stems, grouped by how they arrive. Price and date confirmed on WhatsApp.`,
    h1: "All fresh flowers",
    intro: [
      "Browse fresh flowers online by how they arrive: hand-tied bouquets, arrangements in a vase, box or basket, and cut flowers by the stem. To compare bouquets by flower or colour, start with the bouquet collection.",
      `Choose a design, tell us the recipient city (we take orders for ${CITY_COUNT} cities) and the date, and send it on WhatsApp. We confirm what is available for that day, the price and the delivery details before you pay.`,
    ],
    faqs: [
      {
        question: "What does the quote include?",
        answer:
          "The price of the design for your date, any change or substitution you asked for or we suggest, add-ons such as a vase or a card, and the delivery charge for the recipient's address. You see the whole amount on WhatsApp and accept it before paying. Nothing is charged on this website.",
      },
      {
        question: "How is this page different from the bouquet collection?",
        answer:
          "The bouquet collection lists every bouquet once, with filters by flower, occasion and colour. This page lists every fresh-flower product that is public — bouquets and also flower boxes, baskets and stems — grouped by how it is presented. A design on either page is ordered the same way.",
      },
      {
        question: "Why do most designs show no price?",
        answer:
          "Bouquets and lilies are quoted on WhatsApp because the price depends on the flowers available for your date. Products that show a price keep it; we confirm it before you pay.",
      },
      AREA_FAQ,
    ],
    links: [
      { href: "/categories/bouquets", label: "All bouquets" },
      { href: "/guides/choosing-a-flower-bouquet", label: "How to choose a bouquet" },
      { href: "/occasions", label: "Flowers by occasion" },
      { href: "/locations", label: "Delivery cities" },
      { href: "/guides/sending-flowers-to-another-city", label: "Sending to another city" },
      { href: "/categories/garlands", label: "Wedding garlands" },
      { href: "/categories/pooja-flowers", label: "Pooja flowers" },
    ],
  },

  "pooja-flowers": {
    title: "Pooja Flowers & Jasmine (Malli, Mallige) | Fresh Petals",
    description:
      "Pooja flowers and jasmine (malli / mallige) for daily pooja, festivals and temple offerings: the forms listed online, and any other you need described on WhatsApp. Priced on the day's flower market; availability for your city confirmed on WhatsApp.",
    h1: "Pooja Flowers",
    intro: [
      "Shop fresh flowers for daily pooja (puja), festivals and temple offerings. Ask on WhatsApp for any form not listed below, such as loose jasmine (malli or mallige), gajra, a pooja basket or bulk flowers for a ceremony.",
      "Loose and pooja flower prices move with the daily flower market, so items marked “market price” are quoted on WhatsApp for your date. For regular pooja flowers, see our flower subscriptions.",
    ],
    faqs: [
      {
        question: "Why do some pooja flowers show “market price”?",
        answer:
          "Jasmine and loose pooja flowers change price with each day's market. We quote the day's price on WhatsApp before you confirm the order.",
      },
      AREA_FAQ,
    ],
    links: [
      { href: "/guides/jasmine-pooja-flowers-and-gajra", label: "Jasmine, pooja flowers and gajra: which to order" },
      { href: "/categories/garlands", label: "Wedding garlands" },
      { href: "/categories/car-decoration#garlands-delivered", label: "New car pooja garlands, ready to tie" },
      { href: "/categories/subscriptions", label: "Flower subscriptions" },
      { href: "/categories/floral-torans-and-strings", label: "Fresh flower torans and strings" },
      { href: "/categories/flowerbox", label: "Flower boxes" },
      { href: "/categories/baskets", label: "Flower baskets" },
      { href: "/occasions/wedding", label: "Wedding flowers" },
    ],
  },

  // Vehicle flower decoration (src/data/carDecoration.ts). Every product is
  // quoted; delivery of garlands and on-site decoration are kept apart, and
  // on-site work is never promised for a city.
  "car-decoration": {
    title: "Car Decoration: Car Gajamala & Wedding Car Flowers | Fresh Petals",
    description:
      "Fresh flower car decoration: car gajamala and garlands for a new car or bike delivery, vehicle pooja flowers and wedding car decoration. Delivered ready to tie, or decorated on site where we can reach; quoted on WhatsApp.",
    h1: "Car Decoration",
    intro: [
      "Fresh flowers for vehicles: a gajamala for a new car or bike on delivery day, flowers for a vehicle pooja, and full decoration for a wedding car. The designs below are vehicles we decorated, photographed with the registration plates blanked; the two marked “Concept image” show a style we make to order.",
      "Every listing says whether it is a garland delivered ready to tie, or decoration our team fits on site. On-site decoration depends on where the vehicle is and when, so we confirm it on WhatsApp before anything is booked. Prices depend on the vehicle, the flowers and the date, and are quoted on WhatsApp.",
    ],
    faqs: [
      {
        question: "Do you decorate the car, or deliver the garland?",
        answer:
          "Both, and each design says which. Garlands and strings can be delivered ready for you to tie on. For on-site decoration our team fits the flowers at your home, venue or showroom, where we can reach on your date; we confirm that on WhatsApp first.",
      },
      {
        question: "What do I send for a new car pooja garland or decoration quote?",
        answer:
          "Send the design link, vehicle model, date and city. For on-site fitting, include the showroom or venue locality. Tell us if you need a ready-to-tie car gajamala or flowers fitted on the bonnet or windscreen.",
      },
      {
        question: "Can I drive with the flowers on?",
        answer:
          "Slowly and for short distances, such as from the showroom, a temple or a wedding venue. Keep the windscreen, mirrors, lights and number plates clear, and remove the flowers before a longer drive or a wash.",
      },
      {
        question: "Which flowers are used?",
        answer:
          "Each photograph shows the flowers used on that vehicle — often roses, gerberas, chrysanthemums, marigold and orchids. Flowers depend on the day's market, so we confirm them, and any substitution, in your quote.",
      },
      {
        question: "Do you decorate bikes and scooters?",
        answer:
          "We make rose garlands for two-wheelers, delivered ready to tie, for delivery day or Ayudha Pooja. The listing shows a concept image of the style. Keep the garland clear of the controls, brakes, wheel and the rider's view.",
      },
      AREA_FAQ,
    ],
    links: [
      { href: "/categories/garlands", label: "Wedding garlands" },
      { href: "/categories/pooja-flowers", label: "Pooja flowers" },
      { href: "/occasions/wedding", label: "Wedding flowers" },
      { href: "/custom-orders", label: "Custom orders" },
    ],
  },

  subscriptions: {
    // Names no individual plan: the plans listed are read from the published records, and one may be withdrawn between releases.
    title: "Flower Subscriptions | Regular Flower Delivery Plans | Fresh Petals",
    description:
      "Flower subscription plans for regular deliveries at home. Delivery days, your city and the price are confirmed on WhatsApp; a custom plan can be discussed.",
    h1: "Flower Subscriptions",
    intro: [
      "Regular fresh flowers for the home, or jasmine (malli) for pooja. Each plan below says how often it is delivered, or that the frequency is agreed with you on WhatsApp. If none fits, ask for a custom plan for a home, a pooja or an event.",
      "Choose a plan and send it on WhatsApp. We confirm your delivery days, start date, city and address, and price before the first delivery.",
    ],
    faqs: [
      {
        question: "Can I pause or change my subscription?",
        answer:
          "Message us on WhatsApp with the change you need. Changes to delivery days or flowers are confirmed with you there.",
      },
      AREA_FAQ,
    ],
    links: [
      { href: "/categories/pooja-flowers", label: "Pooja flowers" },
      { href: "/categories/jasmine", label: "Recurring jasmine (malli / mallige)" },
      { href: "/categories/flowerbox", label: "Flower boxes" },
      { href: "/categories/bouquets", label: "Flower bouquets" },
    ],
  },
};

/**
 * Title and description only, for category pages without landing copy whose
 * default title was the bare category name ("Bride | Fresh Petals"). The
 * wording follows the products each page lists (checked on the live site,
 * 31 Oct 2026); headings, intros and product lists are unchanged.
 */
export const CATEGORY_META: Record<string, { title: string; description?: string }> = {
  "by-stems": { title: "Fresh Flower Stems | Roses & Lilies by the Stem | Fresh Petals" },
  baskets: { title: "Flower Baskets | Arranged Flowers for Gifting | Fresh Petals" },
  hampers: { title: "Flower Gift Hampers | Chocolates & Plant Gifts | Fresh Petals" },
  wedding: { title: "Wedding Flowers, Bridal Gajra & Fresh Torans | Fresh Petals" },
  vases: { title: "Flower Vases | Glass & Decorative Vases | Fresh Petals" },
  "floral-tools": { title: "Flower Arranging Tools | Stem Cutter & Flower Food | Fresh Petals" },
  "add-ons": { title: "Flower Gift Add-ons | Chocolates, Cards & More | Fresh Petals" },
  "flower-strings-and-torans": { title: "Fresh Flower Torans for Doors & Pooja | Fresh Petals" },
  flowerbox: {
    title: "Flower Boxes | Fresh Flowers Packed in a Box | Fresh Petals",
  },
  sunflower: {
    title: "Sunflower Bouquets for Gifting | Fresh Petals",
    description:
      "Sunflower bouquets, from sunflowers with greenery to sunflowers with white roses and chrysanthemums, for birthdays, congratulations and thank-you gifts. Price and availability for your date confirmed on WhatsApp.",
  },
  bride: {
    title: "Bridal Flower Accessories | Gajra & Poola Jada | Fresh Petals",
    description:
      "Bridal flower accessories made on request for wedding functions: floral hair styling, poola jada, gajra and other traditional flower requirements. Design and quote discussed on WhatsApp.",
  },
};

export const OCCASION_LANDING: Record<string, LandingContent> = {
  birthday: {
    title: "Birthday Flowers & Bouquets | Send Birthday Flowers | Fresh Petals",
    description:
      `Birthday bouquets with roses, lilies and bright mixed flowers, for delivery in ${CITY_COUNT} cities across India. Choose online, confirm the date and price on WhatsApp.`,
    h1: "Birthday Flowers",
    intro: [
      "Birthday bouquets from our range — rose bouquets, bright mixed flowers and lilies — for someone in any of the cities we deliver to.",
      "Add the recipient city, the birthday date, the recipient's name and a message when you send your cart on WhatsApp. We confirm the flowers, delivery timing and the final total including delivery before you pay.",
    ],
    faqs: [ORDERING_FAQ, AREA_FAQ],
    links: [
      { href: "/categories/bouquets", label: "All bouquets" },
      { href: "/categories/sunflower", label: "Bright sunflower designs" },
      { href: "/categories/bouquets-with-vases", label: "Bouquets that arrive in a vase" },
      { href: "/occasions/anniversary", label: "Anniversary flowers" },
      { href: "/custom-orders", label: "Custom orders" },
    ],
  },

  anniversary: {
    title: "Anniversary Flowers & Rose Bouquets | Fresh Petals",
    description:
      `Anniversary bouquets with roses, lilies and romantic arrangements, for delivery in ${CITY_COUNT} cities across India. Choose online, confirm the date and price on WhatsApp.`,
    h1: "Anniversary Flowers",
    intro: [
      "Anniversary bouquets from our range — rose bouquets and lilies, as assigned to anniversaries — for a couple in any of the cities we deliver to.",
      "Add the recipient city, your anniversary date and a card message when you send your cart on WhatsApp. We confirm the flowers, delivery timing and the final total including delivery before you pay.",
    ],
    faqs: [ORDERING_FAQ, AREA_FAQ],
    links: [
      { href: "/categories/bouquets#roses", label: "Rose bouquets" },
      { href: "/categories/lilies", label: "Lily bouquets" },
      { href: "/occasions/romantic", label: "Romantic flowers in softer colours" },
      { href: "/categories/bouquets", label: "All bouquets" },
      { href: "/occasions/birthday", label: "Birthday flowers" },
      { href: "/custom-orders", label: "Custom orders" },
    ],
  },
};

/**
 * /occasions/wedding once ceremony garlands are public. The page for wider
 * wedding flower needs; /categories/garlands is the page for garland searches.
 */
export const WEDDING_LANDING = {
  title: "Wedding Flowers | Ceremony Garlands & Bouquets | Fresh Petals",
  description:
    "Wedding flowers: made-to-order ceremony garlands with photographs, and gift bouquets, for delivery across India. Tell us the city and date; price and availability on WhatsApp.",
  h1: "Wedding Flowers",
};

/**
 * Ceremony occasions that are indexable on the strength of their public
 * garlands alone. Engagement lists the same garlands as wedding, so it stays
 * out of search until it has its own gift range.
 */
export const CEREMONY_INDEXABLE_OCCASIONS = new Set(["wedding"]);

/**
 * Tag pages that list exactly the same products as another category page
 * (checked on the live site, 12 Oct 2026). They stay reachable; their
 * canonical names the page to index and they are left out of sitemap.xml.
 */
export const CANONICAL_CATEGORY: Record<string, string> = {
  "flower-strings-torans": "floral-torans-and-strings",
  "plants-succulents": "plants-and-succulents",
  diy: "diy-kits",
};

// Reward pages that only restate /rewards (manual referral and loyalty, no
// programme details of their own). Reachable, not indexed.
export const NOINDEX_STATIC_PAGES = new Set(["/loyalty", "/refer-a-friend"]);

// Pages kept for navigation but excluded from search: /categories/same-day
// promises a delivery speed that is not confirmed, and
// /occasions/pooja competes with /categories/pooja-flowers (the page mapped
// to pooja-flower searches) for the same query.
export const NOINDEX_CATEGORY_SLUGS = new Set(["same-day"]);
export const NOINDEX_OCCASION_SLUGS = new Set(["pooja"]);

/** Lowest numeric "₹" amount across price labels, or null if none are numeric. */
export function lowestPrice(products: { priceLabel: string }[]): number | null {
  const amounts = products
    .map((product) => product.priceLabel.match(/₹\s?([\d,]+)/)?.[1])
    .filter((value): value is string => Boolean(value))
    .map((value) => Number(value.replace(/,/g, "")));
  return amounts.length ? Math.min(...amounts) : null;
}
