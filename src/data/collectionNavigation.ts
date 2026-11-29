import { bouquetRange } from "./catalogueRange";
import { categoryMeta, categoryProducts, categorySlugs, slugify } from "./categoryPages";
import { productCatalog, type Product } from "./productCatalog";
import { CANONICAL_CATEGORY, NOINDEX_CATEGORY_SLUGS } from "./seoLanding";
import { DECORATION_HUB_SLUG, isDecoration } from "./flowerDecoration";

export type CollectionLink = { href: string; label: string };

export const COLLECTIONS_LINK: CollectionLink = { href: "/collections", label: "Shop all collections" };

// Shoppers choose by what they are buying. Tag-only pages for colours or
// merchandising stay reachable through their existing routes.
const GROUPS = [
  {
    title: "Bouquets and arrangements",
    slugs: ["bouquets", "rose", "lilies", "sunflower", "hand-tied-bouquets", "bouquets-with-vases", "flowerbox", "baskets", "pet-friendly"],
  },
  {
    title: "Wedding, ceremony, decoration and vehicle flowers",
    slugs: ["garlands", "wedding", "bride", "floral-torans-and-strings", "flower-strings-and-torans", "events", "car-decoration"],
  },
  {
    title: "Pooja flowers, stems and subscriptions",
    slugs: ["pooja-flowers", "jasmine", "by-stems", "roses", "fragrant-lilies", "bulk-orders", "subscriptions"],
  },
  {
    title: "Gifts, vases and flower care",
    slugs: ["corporate-floral-gifting", "hampers", "offers", "plants-and-succulents", "dried-flowers", "vases", "floral-tools", "diy-kits", "add-ons", "room-mist-and-diffuser", "stationery"],
  },
];

const LABELS: Record<string, string> = {
  bouquets: "Flower bouquets",
  wedding: "Wedding flowers and decor",
  bride: "Bridal flower accessories",
  offers: "Flower offers and budget options",
  flowerbox: "Flower boxes",
  baskets: "Flower baskets",
  "by-stems": "Flowers by the stem",
  "bulk-orders": "Bulk flowers for temples and events",
  subscriptions: "Flower subscriptions",
  hampers: "Gift hampers",
  "add-ons": "Gifting and flower add-ons",
  "corporate-floral-gifting": "Corporate floral gifting",
};

const collectionLink = (slug: string): CollectionLink => ({
  href: `/categories/${slug}`,
  label: LABELS[slug] ?? categoryMeta(slug).name,
});

function isIndexableCategory(slug: string) {
  return !NOINDEX_CATEGORY_SLUGS.has(slug) && !CANONICAL_CATEGORY[slug];
}

/** Populated canonical pages handled by categories/[slug].astro. */
export function indexableCategorySlugs(catalogue: Product[]) {
  return categorySlugs(productCatalog).filter((slug) => isIndexableCategory(slug) && categoryProducts(slug, catalogue).primary.length > 0);
}

export function collectionGroups(catalogue: Product[], garlandLinks: CollectionLink[] = []) {
  const available = new Map(indexableCategorySlugs(catalogue).map((slug) => [slug, collectionLink(slug)]));
  if (bouquetRange(catalogue).length) available.set("bouquets", collectionLink("bouquets"));
  available.set("corporate-floral-gifting", collectionLink("corporate-floral-gifting"));
  // The events page is the Fresh Flower Decoration hub while a design is published (src/data/flowerDecoration.ts).
  if (available.has(DECORATION_HUB_SLUG) && catalogue.some(isDecoration)) available.set(DECORATION_HUB_SLUG, { href: `/categories/${DECORATION_HUB_SLUG}`, label: "Fresh flower decoration (Bengaluru)" });
  const groups = GROUPS.map(({ title, slugs }) => ({
    title,
    links: slugs.flatMap((slug) => {
      const link = available.get(slug);
      available.delete(slug);
      if (slug === "garlands") return garlandLinks;
      return link ? [link] : [];
    }),
  })).filter(({ links }) => links.length);

  // Give a new primary product category a route from the directory as soon as
  // it has a public range. Tag-only collections don't create a new department.
  const primarySlugs = new Set(catalogue.map((product) => slugify(product.category)));
  const remaining = [...available].filter(([slug]) => primarySlugs.has(slug)).map(([, link]) => link);
  if (remaining.length) groups.push({ title: "More collections", links: remaining });
  return groups;
}

const NEIGHBOURS: Record<string, string[]> = {
  "car-decoration": ["floral-torans-and-strings", "pooja-flowers", "wedding"],
  events: ["pooja-flowers", "floral-torans-and-strings", "corporate-floral-gifting"],
  "pooja-flowers": ["floral-torans-and-strings", "jasmine", "bulk-orders", "subscriptions"],
  "floral-torans-and-strings": ["pooja-flowers", "flower-strings-and-torans", "wedding"],
  "flower-strings-and-torans": ["pooja-flowers", "jasmine", "wedding"],
  wedding: ["bride", "floral-torans-and-strings", "car-decoration"],
  bride: ["wedding", "floral-torans-and-strings"],
  subscriptions: ["pooja-flowers", "jasmine", "flowerbox"],
  jasmine: ["pooja-flowers", "subscriptions", "floral-torans-and-strings"],
  "by-stems": ["roses", "fragrant-lilies", "vases", "floral-tools"],
  roses: ["by-stems", "rose", "vases"],
  "fragrant-lilies": ["by-stems", "lilies", "vases"],
  flowerbox: ["baskets", "subscriptions", "diy-kits"],
  baskets: ["flowerbox", "hampers", "bouquets-with-vases"],
  hampers: ["corporate-floral-gifting", "baskets", "stationery"],
  vases: ["bouquets-with-vases", "by-stems", "floral-tools"],
  "floral-tools": ["by-stems", "diy-kits", "vases"],
  "dried-flowers": ["vases", "plants-and-succulents"],
  "plants-and-succulents": ["hampers", "dried-flowers", "vases"],
  "add-ons": ["stationery", "hampers", "vases"],
  "diy-kits": ["by-stems", "floral-tools", "flowerbox"],
};

export function relatedCollectionLinks(slug: string, indexableSlugs: Set<string>) {
  return (NEIGHBOURS[slug] ?? []).filter((target) => indexableSlugs.has(target)).map(collectionLink);
}

/** A product breadcrumb must lead to a public collection that lists the product. */
export function productCollections(catalogue: Product[]) {
  const slugs = indexableCategorySlugs(catalogue);
  const membership = new Map(slugs.map((slug) => [slug, new Set(categoryProducts(slug, catalogue).primary.map((product) => product.slug))]));
  membership.set("bouquets", new Set(bouquetRange(catalogue).map((product) => product.slug)));
  return new Map(catalogue.map((product) => {
    const stored = slugify(product.category);
    const canonical = CANONICAL_CATEGORY[stored] ?? stored;
    const options = [canonical, "bouquets", ...slugs];
    const parent = options.find((slug) => membership.get(slug)?.has(product.slug));
    return [product.slug, parent ? collectionLink(parent) : COLLECTIONS_LINK];
  }));
}
