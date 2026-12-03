// Flower-specific garland collections (/categories/garlands/<flower>) and the
// garland listing's own search-landing copy. A collection is a filter
// membership of the live garland designs (src/data/garlands.ts): it lists
// whatever is public right now, and with no public design it is neither
// indexable nor linked.
//
// Copy rules. Everything here describes what the photographs and catalogue
// titles show (colours, bands, hangers, tassels). Flower filters are assigned
// from the photographs, so the exact flowers, the length, single or pair,
// preparation time and price are never stated: they are listed as points to
// confirm on WhatsApp. No delivery speed, durability or price claim.
import type { GarlandFilterKey } from "./garlandRules";
import type { LandingFaq, LandingLink } from "./seoLanding";
import { serviceCityCount } from "./serviceCities";

export const GARLANDS_PATH = "/categories/garlands";
export const GARLAND_GUIDE_PATH = "/guides/choosing-wedding-garlands";

/** Where garlands are delivered, as confirmed by the owner (src/data/serviceCities.ts). No speed or fee is stated. */
export const GARLAND_COVERAGE = `We take garland orders for ${serviceCityCount()} cities across India. Send the recipient city, the address and the ceremony date on WhatsApp, and we confirm whether the design can be made and delivered there before anything is made.`;

/** What every garland enquiry settles before an order is accepted. */
export const GARLAND_CONFIRM_POINTS: { label: string; detail: string }[] = [
  { label: "Colour", detail: "The shades in the photograph, or the ones that match your outfits." },
  { label: "Flowers", detail: "The collections are grouped from the photographs. We confirm the exact flowers for your date." },
  { label: "Length", detail: "Tell us the length you want, or who will wear it, and we confirm what we can make." },
  { label: "Single or pair", detail: "Say whether you need one garland, a pair for the couple, or more." },
  { label: "Ceremony date", detail: "Share the date and time so we can check flower availability." },
  { label: "Quote", detail: "We send the price on WhatsApp. Nothing is charged on this website." },
];

/**
 * The guide's six-design pilot: two rose, two lotus and two tuberose designs,
 * each already an example in the guide. Each is described fact by fact on the
 * guide (#six-designs) and on its own page. A code that is not public drops
 * out; nothing here is a stock or specification claim.
 */
export const GARLAND_PILOT: { code: string; group: "rose" | "lotus" | "tuberose" }[] = [
  { code: "FP-G001", group: "rose" },
  { code: "FP-G034", group: "rose" },
  { code: "FP-G106", group: "lotus" },
  { code: "FP-G035", group: "lotus" },
  { code: "FP-G086", group: "tuberose" },
  { code: "FP-G085", group: "tuberose" },
];
export const GARLAND_PILOT_ANCHOR = "six-designs";
export const isPilotGarland = (code: string) => GARLAND_PILOT.some((entry) => entry.code === code);
export const GARLAND_PILOT_CODES = GARLAND_PILOT.map((entry) => entry.code);

/**
 * The pilot designs that are in `garlands` (pass the public list), in pilot
 * order, optionally for one group. A design no longer public is simply absent,
 * so no page keeps promoting it.
 */
export function pilotGarlands<T extends { garland: { code: string } }>(garlands: T[], group?: string): (T & { group: string })[] {
  return GARLAND_PILOT.filter((entry) => !group || entry.group === group).flatMap((entry) =>
    garlands.filter((product) => product.garland.code === entry.code).map((product) => ({ ...product, group: entry.group }))
  );
}

type EvidenceDesign = {
  code: string;
  title: string;
  filters: readonly string[];
  filterRecipeVerified?: boolean;
  soldUnit: string | null;
  length: string | null;
  flowerRecipe: string | null;
  weightOrThickness: string | null;
  finish?: string | null;
  leadTime: string | null;
  substitutionPolicy: string | null;
  image: { alt: string };
};

/**
 * One design's evidence in three parts, from its own record (its name is the page or card heading):
 *  - onRecord: facts the record holds (code, browsing group, and any
 *    specification the admin has filled in);
 *  - photograph: what its photograph is described as showing;
 *  - toConfirm: every specification the record leaves empty, then price and
 *    delivery, which are always confirmed for the order.
 * The browsing group is a way of sorting photographs, unless the admin has
 * recorded the flowers, and is labelled so.
 */
export function garlandEvidence(design: EvidenceDesign) {
  const groups = design.filters
    .map((key) => garlandCollection(key)?.label ?? (key === "designer-mixed" ? "Designer and mixed garlands" : null))
    .filter((label): label is string => !!label);
  const specs: [string, string | null | undefined][] = [
    ["Sold as (one garland or a pair)", design.soldUnit],
    ["Length", design.length],
    ["Flowers used", design.flowerRecipe],
    ["Thickness", design.weightOrThickness],
    ["Finish", design.finish],
    ["Preparation time", design.leadTime],
    ["Substitutions", design.substitutionPolicy],
  ];
  const onRecord = [
    { label: "Design code", value: design.code },
    ...(groups.length ? [{ label: design.filterRecipeVerified ? "Flower group" : "Browsed under", value: `${groups.join(", ")}${design.filterRecipeVerified ? "" : " (sorted from the photograph, not a list of flowers)"}` }] : []),
    ...specs.filter(([, value]) => !!value).map(([label, value]) => ({ label, value: value as string })),
  ];
  const photograph = design.image.alt && design.image.alt !== design.title ? design.image.alt.trim().replace(/([^.!?])$/, "$1.") : null;
  const toConfirm = [...specs.filter(([, value]) => !value).map(([label]) => label), "Price for your date", "Delivery to the address on your date"];
  return { onRecord, photograph, toConfirm };
}

export type GarlandCollection = {
  key: Extract<GarlandFilterKey, "rose" | "lotus" | "tuberose">;
  path: string;
  /** Short link label ("Rose garlands"). */
  label: string;
  title: string;
  description: string;
  h1: string;
  intro: string;
  /** Selection guidance grounded in the designs' photographs and titles. */
  guidance: { heading: string; body: string }[];
  faqs: LandingFaq[];
};

export const GARLAND_COLLECTIONS: GarlandCollection[] = [
  {
    key: "rose",
    path: `${GARLANDS_PATH}/rose`,
    label: "Rose garlands",
    title: "Rose Wedding Garlands | Varmala & Poola Mala | Fresh Petals",
    description:
      "Rose wedding garlands (varmala, poola mala) photographed by Fresh Petals: red, pink, peach and ivory designs. Price and details on WhatsApp.",
    h1: "Rose Wedding Garlands",
    intro:
      "Rose garlands for the wedding exchange (varmala, jaimala, poola mala), made to order. Each design below is a photograph of a garland we can make; open one to see it in full and enquire with its design code.",
    guidance: [
      {
        heading: "Start with the colour",
        body: "The photographs include single-colour red, pink, peach, ivory and white rose garlands, and two-colour designs such as red with white or pink with white. Pick the one closest to your outfits, then tell us if you want a shade changed.",
      },
      {
        heading: "Look at how the roses are divided",
        body: "Some designs are roses from top to bottom. Others are broken up with rings, bands or whole sections of baby's breath, or alternate blocks of two rose colours. The more filler, the lighter the colour reads from a distance.",
      },
      {
        heading: "Check the hangers and tassels",
        body: "In the photographs, the top is finished with pearl strands, gold-coloured bead strands or cord, and the ends with rose tassels, gold-coloured cones or bead tassels. If you prefer a different finish from the photograph, ask for it when you enquire.",
      },
    ],
    faqs: [
      {
        question: "Can a rose garland be made in a different colour from the photograph?",
        answer:
          "Ask us on WhatsApp with the design code and the colours you want. Roses depend on what is available for your date, so we confirm the colours we can make before you order.",
      },
      {
        question: "Are the garlands in the photographs sold as a pair?",
        answer:
          "Many photographs show two garlands together, but the listing does not fix a quantity. Tell us whether you need one, a pair or more, and we quote for that.",
      },
    ],
  },
  {
    key: "lotus",
    path: `${GARLANDS_PATH}/lotus`,
    label: "Lotus garlands",
    title: "Lotus Wedding Garlands | Varmala & Poola Mala | Fresh Petals",
    description:
      "Lotus wedding garlands photographed by Fresh Petals: closed-bud and open pink lotus designs, some with jasmine or roses. Price on WhatsApp.",
    h1: "Lotus Wedding Garlands",
    intro:
      "Lotus garlands for the wedding exchange (varmala, poola mala), made to order. Most are pink lotus, shown as closed buds or opened flowers; open a design to see it in full and enquire with its design code.",
    guidance: [
      {
        heading: "Closed buds or open flowers",
        body: "Closed-bud designs keep a slim, even line of pointed pink buds. Open-lotus designs fold the petals back so each flower shows its layers and looks fuller. The design titles say which is which.",
      },
      {
        heading: "Lotus alone, or with another flower",
        body: "Some photographs show lotus from top to bottom, with green leaves or baby's breath between the flowers. Others show a lotus band or spaced lotus in a white garland that looks like jasmine, or lotus with red roses. White lotus appears in a few photographs.",
      },
      {
        heading: "Check the ends",
        body: "Many lotus designs finish with lotus tassels or clusters of buds, on pearl or gold-coloured bead hangers. Lotus is seasonal, so ask us early: we confirm whether it is available for your date.",
      },
    ],
    faqs: [
      {
        question: "Is lotus available all year?",
        answer:
          "Not reliably. Send us your ceremony date on WhatsApp with the design code and we confirm whether lotus is available for it, or suggest the closest design we can make.",
      },
      {
        question: "Can I have a lotus garland with jasmine?",
        answer:
          "Several photographs in this collection show lotus with a white garland that looks like jasmine. Share the design code, or tell us how much of each you want, and we confirm the flowers we can make it with for your date.",
      },
    ],
  },
  {
    key: "tuberose",
    path: `${GARLANDS_PATH}/tuberose`,
    label: "Tuberose garlands",
    title: "Tuberose (Rajnigandha) Wedding Garlands | Fresh Petals",
    description:
      "Tuberose (rajnigandha, sampangi) wedding garlands photographed by Fresh Petals: white garlands with coloured bands and rose panels. Price on WhatsApp.",
    h1: "Tuberose Wedding Garlands",
    intro:
      "Tuberose (rajnigandha, sampangi) garlands for the wedding exchange, made to order. These are the dense white garlands, usually marked with coloured bands; open a design to see it in full and enquire with its design code.",
    guidance: [
      {
        heading: "Choose the band colours",
        body: "The white body stays the same; the bands change the look. The photographs show red and gold-coloured bands, blue, teal and green bands, and multicolour sets. Match them to the outfits or to each other for a pair.",
      },
      {
        heading: "Plain bands or flower panels",
        body: "Some designs carry narrow bands near the top and at the tassels only. Others have a broad panel of red or pink roses or buds in the middle, which makes the garland look richer from the front.",
      },
      {
        heading: "Check the tassels",
        body: "The ends are finished with rose tassels, tassel balls, frill tassels or gold-coloured trim. Tell us if you want the tassels from one design on another.",
      },
    ],
    faqs: [
      {
        question: "Can the band colours be changed?",
        answer:
          "Ask us on WhatsApp with the design code and the colours you want. We confirm what we can make for your date before you order.",
      },
      {
        question: "What is tuberose called locally?",
        answer:
          "Tuberose is also known as rajnigandha, sampangi and sugandharaja. If you know the garland by another name, send us a photograph and we will tell you whether we can make it.",
      },
    ],
  },
];

export const garlandCollection = (key: string) => GARLAND_COLLECTIONS.find((collection) => collection.key === key) ?? null;

/** The collections that currently list at least one design, with their counts. */
export function populatedCollections<T extends { garland: { filters: string[] } }>(garlands: T[]) {
  return GARLAND_COLLECTIONS.map((collection) => ({
    collection,
    count: garlands.filter((product) => product.garland.filters.includes(collection.key)).length,
  })).filter((entry) => entry.count > 0);
}

/** /categories/garlands: the page for wedding garland, flower garland and poola mala searches. */
export const GARLANDS_LANDING = {
  title: "Wedding Garlands | Poola Mala, Varmala & Jaimala | Fresh Petals",
  description:
    "Wedding garlands (poola mala, varmala, jaimala) made to order: rose, lotus, tuberose and designer designs with photographs. Price on WhatsApp.",
  intro:
    "Wedding garlands (poola mala, varmala, jaimala) made to order for delivery across India. Filter by the main flower, open a design to see it in full, and enquire on WhatsApp with its design code. Tell us whether you need one garland or a matching pair; we confirm the flowers, length and price with you there. No pincode or delivery slot is needed to browse.",
  faqs: [
    {
      question: "How do I order a wedding garland?",
      answer:
        "Open the design you like and tap Enquire on WhatsApp. The message carries the design code and quantity. Tell us whether you need a single garland or a matching pair for the bride and groom. We confirm the flowers, length, availability and price for your ceremony date.",
    },
    {
      question: "Where do you deliver garlands?",
      answer: GARLAND_COVERAGE,
    },
    {
      question: "Why is there no price on the page?",
      answer:
        "Garland prices depend on the flowers, the length and the date. We send the price for the design you choose on WhatsApp before you order.",
    },
  ] satisfies LandingFaq[],
  links: [
    { href: GARLAND_GUIDE_PATH, label: "How to choose a wedding garland" },
    { href: `${GARLAND_GUIDE_PATH}#six-designs`, label: "Six designs, fact by fact" },
    { href: "/locations/bengaluru", label: "Garlands for Bengaluru" },
    { href: "/occasions/wedding", label: "Wedding flowers" },
    { href: "/categories/pooja-flowers", label: "Pooja flowers" },
    { href: "/categories/car-decoration#garlands-delivered", label: "Ready-to-tie car garlands" },
    { href: "/custom-orders", label: "Custom orders" },
  ] satisfies LandingLink[],
};
