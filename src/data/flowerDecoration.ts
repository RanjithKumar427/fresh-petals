// Fresh Flower Decoration: scheduled flower set-ups in Bengaluru, quoted on
// WhatsApp (category "Flower Decoration" in src/data/productCatalog.ts,
// listed on /categories/events, docs/flower-decoration.md).
//
// The hub becomes the decoration page only once at least one design is
// published (its database record, scripts/seed-range.mjs decoration);
// until then /categories/events is the earlier "Event Flowers & Decor" list.
// A package (Door + Pooja Flowers, Office Opening Flowers) is an enquiry,
// not a product record, and is shown only while every design it uses is
// public. Installations are Bengaluru only and are scheduled jobs: they are
// not part of the Bengaluru 2-hour delivery offer.
import type { Product } from "./productCatalog";
import type { LandingContent } from "./seoLanding";

export const DECORATION_CATEGORY = "Flower Decoration";
/** The hub and canonical URL; /categories/flower-decoration is an alias of it. */
export const DECORATION_HUB_SLUG = "events";
export const DECORATION_HUB_PATH = `/categories/${DECORATION_HUB_SLUG}`;
export const DECORATION_IMAGE_DIR = "/images/flower-decoration";
/** Where decoration is set up (src/data/serviceCities.ts slug). */
export const DECORATION_CITIES = ["bengaluru"] as const;
export const DECORATION_CITY_NAME = "Bengaluru";
export const DECORATION_CITY_MESSAGE = "Flower decoration is set up in Bengaluru only. Choose Bengaluru, or ask about flowers delivered to your city instead.";

export type DecorationJob = "doorway" | "entrance" | "pooja" | "tables" | "counters";
export type DecorationSectionId = "door-flower-decoration" | "pooja-backdrop-flowers" | "table-reception-flowers";

export const DECORATION_SECTIONS: { id: DecorationSectionId; label: string; note: string }[] = [
  {
    id: "door-flower-decoration",
    label: "Door Flower Decoration",
    note: "Fresh flowers fitted to an existing doorway or entrance: a corner cluster, an L-shape, a full frame, or hanging swags. Freestanding arches and wall décor are not part of this range.",
  },
  {
    id: "pooja-backdrop-flowers",
    label: "Pooja Backdrop Flowers",
    note: "Flowers for the frame of your own shrine or pooja mandir. The deity and the area in front are kept clear for the ritual.",
  },
  {
    id: "table-reception-flowers",
    label: "Table & Reception Flowers",
    note: "Low arrangements for tables and reception counters, quoted by how many you need.",
  },
];

export type DecorationFacts = {
  section: DecorationSectionId;
  job: DecorationJob;
  /** The card's one line: the unit the quote is per. */
  unit: string;
  /** Colour or flower options offered on the same listing. */
  options?: string[];
  /** How the options line reads in the WhatsApp draft (default "Option"). */
  optionLabel?: string;
  /** Extra lines this design's draft asks for. */
  ask?: string[];
  /** What the quote confirms, in the draft's closing (fitting, rental, removal). Default: the shared closing. */
  quoteConfirms?: string;
  /** What the quote covers and what it does not. */
  covers: string[];
  /** What is confirmed with the quote. */
  confirm: string[];
};

export const DECORATION_FACTS: Record<string, DecorationFacts> = {
  "fresh-flower-door-corner": {
    section: "door-flower-decoration",
    job: "doorway",
    unit: "Quoted per doorway",
    options: ["Purple & cream (starting palette)"],
    covers: ["One corner cluster, upper left or upper right, with a short trail across the top of the door frame", "Set up on site at your doorway"],
    confirm: ["Door width and height, and which corner", "Colours (purple and cream to start)", "How it is fixed to your door frame, the set-up time, and whether removal after the event is included"],
  },
  "l-shaped-door-flower-decoration": {
    section: "door-flower-decoration",
    job: "entrance",
    unit: "Quoted per doorway, with a left or right drop",
    options: ["Red & yellow", "Purple & cream", "White & green"],
    optionLabel: "Colours",
    ask: ["Drop on the left or the right: "],
    covers: ["Flowers across the full width of the door header and down one side, left or right, to the floor or to the height agreed", "Set up on site on your existing door frame"],
    confirm: ["Door width and height, and which side the drop goes", "Colours (red and yellow, purple and cream, or white and green)", "How it is fixed to your door frame, the set-up time, and whether removal after the event is included"],
    quoteConfirms: "fitting (how the flowers are fixed to the door frame), any rental, removal after the event, and the total",
  },
  "full-floral-entrance-frame": {
    section: "door-flower-decoration",
    job: "entrance",
    unit: "Quoted per entrance",
    options: ["Purple & white", "Yellow & white", "Red & yellow"],
    optionLabel: "Colours",
    ask: ["Existing frame or pillars at the entrance (yes or no): "],
    covers: ["Flowers across the top and down both sides of one entrance", "Coverage, whether a frame is supplied or the flowers are fitted to your entrance, and the fitting are confirmed in the quote", "Floor arrangements and pots are not included unless quoted"],
    confirm: ["Opening width and height", "How much of the top and sides is covered, and the colours", "Whether we supply a frame (and whether it is a rental collected after the event) or fit to your entrance, how it is fitted, the set-up time, and removal"],
    quoteConfirms: "coverage (top and both sides), fitting to your entrance, whether a frame is supplied and whether it is a rental, removal after the event, and the total",
  },
  "traditional-flower-swag-entrance": {
    section: "door-flower-decoration",
    job: "entrance",
    unit: "Quoted per entrance",
    options: ["White & green", "Marigold & white", "Pink & white"],
    optionLabel: "Colours",
    ask: ["Side drops wanted (yes or no): "],
    covers: ["Layered hanging flower swags across the top of one entrance", "Side drops are optional and quoted if you want them", "Flower-covered pillars and floor greenery are not included unless quoted"],
    confirm: ["Opening width and height, and how many swag layers", "Whether you want side drops, and the colours", "How the swags are hung, any support or rental needed, the set-up time, and removal"],
    quoteConfirms: "how the swags are hung and fitted, whether side drops are included, any support or rental, removal after the event, and the total",
  },
  "marigold-white-pooja-frame-flowers": {
    section: "pooja-backdrop-flowers",
    job: "pooja",
    unit: "Quoted per shrine frame",
    covers: ["One shallow swag across the top of your shrine frame and two short drops at the sides", "Set up on site on the frame you already have: the quote is for the flowers and their fitting, and no frame is supplied"],
    confirm: ["Frame width and height, and what it is made of", "How the flowers are fixed without touching the ritual area", "Set-up time before the pooja, and whether removal is included"],
  },
  "low-table-flower-centrepiece": {
    section: "table-reception-flowers",
    job: "tables",
    unit: "Quoted per table",
    options: ["Pink Rose", "Coral Gerbera & Rose"],
    covers: ["One low round arrangement per table, low enough for guests to see across it", "Arranged in a low vessel, included in the quote"],
    confirm: ["How many tables, and the option (Pink Rose, or Coral Gerbera & Rose)", "Which vessel is used, and whether it is yours to keep or a rental collected after the event", "Delivery and set-up time"],
  },
  "reception-desk-flower-pair": {
    section: "table-reception-flowers",
    job: "counters",
    unit: "Quoted per counter (a matching pair)",
    covers: ["Two matching low arrangements for one reception counter", "Floor-standing flowers are separate styling and quoted separately"],
    confirm: ["How many counters, and their length", "Which vessels are used, and whether they are kept or rented and collected", "Set-up time"],
  },
};

export const isDecoration = (product: Pick<Product, "category">) => product.category === DECORATION_CATEGORY;
export const decorationFacts = (slug: string): DecorationFacts | undefined => DECORATION_FACTS[slug];

/** Published designs grouped by section, in section order; empty sections are left out. */
export function decorationSections<T extends Pick<Product, "slug" | "category">>(products: T[]) {
  return DECORATION_SECTIONS.map((section) => ({
    ...section,
    products: products.filter((product) => isDecoration(product) && DECORATION_FACTS[product.slug]?.section === section.id),
  })).filter((section) => section.products.length > 0);
}

/** Lines every decoration enquiry asks for, by kind of job. Contact details come later, in the chat. */
function jobLines(jobs: DecorationJob[]): string[] {
  const lines = ["Event date: ", "Locality or pincode in Bengaluru: "];
  if (jobs.some((job) => job === "doorway" || job === "pooja")) {
    lines.push("Approximate width (doorway or frame): ", "Set-up time: ", "I'll attach a photo of the doorway or frame here in WhatsApp.");
  }
  if (jobs.includes("entrance") && !jobs.includes("doorway")) {
    lines.push("Opening width and height: ", "Set-up time: ", "I'll attach a photo of the venue and entrance here in WhatsApp.");
  }
  if (jobs.includes("tables")) lines.push("Number of tables: ");
  if (jobs.includes("counters")) lines.push("Number of counters: ");
  return lines;
}

const CLOSING = "Please confirm availability, what the quote covers (fitting, any rental and removal) and the total. I understand this is a scheduled set-up, not 2-hour delivery.";

/** The WhatsApp draft for one design (the recipient city line is added by the enquiry gate). */
export function decorationDraft(product: Pick<Product, "name" | "slug">, url: string): string {
  const facts = DECORATION_FACTS[product.slug];
  const lines = [`Hi Fresh Petals, I'd like a quote for flower decoration: ${product.name}.`, `Link: ${url}`];
  if (facts?.options && facts.options.length > 1) lines.push(`${facts.optionLabel ?? "Option"}: ${facts.options.join(" / ")}`);
  lines.push(...jobLines(facts ? [facts.job] : []), ...(facts?.ask ?? []), "");
  lines.push(facts?.quoteConfirms ? `Please confirm in the quote: ${facts.quoteConfirms}. I understand this is a scheduled set-up, not 2-hour delivery.` : CLOSING);
  return lines.join("\n");
}

export type DecorationPackage = { id: string; name: string; forWhom: string; summary: string; designs: string[]; coverage: string };

/** Packages reuse the designs; no product records. Entrance coverage is confirmed in the quote. */
export const DECORATION_PACKAGES: DecorationPackage[] = [
  {
    id: "door-pooja-flowers",
    name: "Door + Pooja Flowers",
    forWhom: "For a gruhapravesha or housewarming",
    summary: "The door corner and the pooja frame flowers, set up together before the ceremony.",
    designs: ["fresh-flower-door-corner", "marigold-white-pooja-frame-flowers"],
    coverage: "We confirm in the quote which doorway is covered and the set-up time before the muhurtham.",
  },
  {
    id: "office-opening-flowers",
    name: "Office Opening Flowers",
    forWhom: "For an office or shop opening",
    summary: "The door corner for the entrance and a reception desk pair, set up before guests arrive.",
    designs: ["fresh-flower-door-corner", "reception-desk-flower-pair"],
    coverage: "We confirm in the quote which entrance is covered, how many counters, and the set-up time.",
  },
];

/** A package is offered only while every design it uses is public. */
export function availablePackages(publicSlugs: Set<string>): DecorationPackage[] {
  return DECORATION_PACKAGES.filter((pack) => pack.designs.every((slug) => publicSlugs.has(slug)));
}

export function packageDraft(pack: DecorationPackage, names: Record<string, string>, url: string): string {
  const jobs = pack.designs.map((slug) => DECORATION_FACTS[slug]?.job).filter((job): job is DecorationJob => Boolean(job));
  return [
    `Hi Fresh Petals, I'd like a quote for flower decoration: ${pack.name} (${pack.designs.map((slug) => names[slug] ?? slug).join(" + ")}).`,
    `Link: ${url}`,
    ...jobLines(jobs),
    "Which entrance or doorway: ",
    "",
    CLOSING,
  ].join("\n");
}

/** The hub's search title and copy, used only while a design is public (src/data/seoLanding.ts). */
export const DECORATION_HUB_TITLE = "Fresh Flower Decoration in Bengaluru | Fresh Petals";

/**
 * Search landing for /categories/events while it is the decoration hub (at
 * least one design published). Kept out of CATEGORY_LANDING in
 * src/data/seoLanding.ts: that copy is national, and this service is set up
 * in Bengaluru only.
 */
export const DECORATION_LANDING: LandingContent = {
  title: DECORATION_HUB_TITLE,
  description:
    "Fresh flower decoration set up in Bengaluru: doorways, entrance frames and swags, pooja frame flowers, table centrepieces and reception pairs. Quoted on WhatsApp.",
  h1: "Fresh Flower Decoration",
  intro: [
    "Fresh flowers set up by our team in Bengaluru for a gruhapravesha, a pooja, an office opening or a family event: flowers for your doorway or entrance, from a corner cluster to a full frame or hanging swags, flowers for your shrine frame, and low arrangements for tables and reception counters.",
    "Each design is quoted on WhatsApp for your date and locality, saying what it covers, including any fitting, rental and removal.",
  ],
  faqs: [
    {
      question: "Which cities do you decorate in?",
      answer: "Bengaluru only for now. For flowers delivered in other cities, see our bouquets and pooja flowers.",
    },
    {
      question: "What do you need from me for a quote?",
      answer:
        "The design, the event date and your locality. For a doorway, entrance or shrine frame, its size, the set-up time and a photo you can attach on WhatsApp; for tables or counters, how many.",
    },
    {
      question: "Do you decorate a whole entrance?",
      answer: "Yes: the Full Floral Entrance Frame covers the top and both sides of one entrance, and the swag entrance hangs layered swags across it. The quote confirms the coverage, whether a frame is supplied, the fitting and removal. Freestanding arches and wall décor are not part of this range.",
    },
    {
      question: "Is the frame or vessel included?",
      answer:
        "For pooja frame flowers we decorate the frame you already have; no frame is supplied. Table and counter arrangements come in a low vessel included in the quote, and we confirm whether it is yours to keep or collected after the event.",
    },
  ],
  links: [
    { href: "/categories/pooja-flowers", label: "Pooja flowers" },
    { href: "/categories/floral-torans-and-strings", label: "Fresh flower torans" },
    { href: "/categories/corporate-floral-gifting", label: "Corporate floral gifting" },
  ],
};

/** Published designs in a hub section, for a link from another page (housewarming, pooja, corporate). */
export function publishedDecorations<T extends Product>(publicCatalogue: T[], sections?: DecorationSectionId[]): T[] {
  return publicCatalogue.filter((product) => isDecoration(product) && (!sections || sections.includes(DECORATION_FACTS[product.slug]?.section)));
}
