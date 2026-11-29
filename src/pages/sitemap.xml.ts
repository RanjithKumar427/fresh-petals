import type { APIRoute } from "astro";
import { loadPublicCatalogue } from "../server/services/PublicCatalogue";
import { COLLECTIONS_LINK, indexableCategorySlugs } from "../data/collectionNavigation";
import { NOINDEX_STATIC_PAGES } from "../data/seoLanding";
import { LOCATIONS_PATH, hasHub, hubPath, publishedHubs, serviceableCities } from "../data/serviceCities";
import { CITY_HUBS, cityHub } from "../data/cityHubs";
import { GUIDES, GUIDES_PATH } from "../data/guides";
import { IMAGE_SITEMAP_NS, productImages, urlEntry } from "../data/imageSitemap";
import { CORPORATE_FLORAL_GIFTING_LINK } from "../data/navigation";

// Prerendered — built once at build time from the exact same real data
// every other page already uses, not a second, parallel catalogue.
//
// Populated canonical category URLs use the same membership as the catalogue
// pages and the collections directory.
//
// Deliberately excluded (see robots.txt.ts and the SEO milestone's own
// "do not index private routes" rule): /admin, /api, /cart, /auth. None
// of those are storefront content, and /cart is explicitly per-customer
// browsing state, not a page with any content to index.
//
// Only indexable pages are listed, in the same slash-less form the
// canonical tags use: /search (a noindexed full-catalogue list), empty
// categories and the NOINDEX_* slugs in src/data/seoLanding.ts are left
// out. Occasion pages are rendered on request from the admin's occasion
// assignments, so the live sitemap-occasions.xml lists the ones that
// currently have products (also named in robots.txt).
//
// Garland designs are managed in the admin and change without a deployment,
// so their product pages are listed by the live sitemap-garlands.xml
// (also named in robots.txt). /categories/garlands, which is rendered on
// request and always lists the event-garland orders, is listed here.
export const prerender = true;

const staticPages = [
  "/",
  COLLECTIONS_LINK.href,
  "/custom-orders",
  CORPORATE_FLORAL_GIFTING_LINK.href,
  "/about",
  "/occasions",
  "/shipping",
  "/faqs",
  "/contact",
  "/privacy",
  "/terms",
  "/refunds",
  "/reviews",
  "/rewards",
  "/loyalty",
  "/refer-a-friend",
];

export const GET: APIRoute = async ({ site }) => {
  const publicCatalogue = await loadPublicCatalogue();
  const categoryPaths = indexableCategorySlugs(publicCatalogue).map((slug) => `/categories/${slug}`);
  // Product pages exist for public catalogue products only (products/[slug].astro).
  const productPaths = publicCatalogue.map((product) => `/products/${product.slug}`);

  // /categories/bouquets and /categories/garlands are rendered on request
  // and always list products; the occasion pages follow the admin's
  // assignments and are listed by the live sitemap-occasions.xml.
  // The garland listing, its flower collections and the garland guide follow
  // garland publication, so the live sitemap-garlands.xml lists them. No
  // <lastmod> for these: prebuilt pages carry no reliable modification date.
  const paths = [...staticPages.filter((path) => !NOINDEX_STATIC_PAGES.has(path)), "/categories/bouquets", ...categoryPaths, ...productPaths];

  // The city directory and the published city pages only: a city without a
  // page has no URL to list. Their <lastmod> is the date their content was
  // last written (src/data/cityHubs.ts), not the time of the build.
  const hubs = publishedHubs().flatMap((city) => {
    const hub = cityHub(city.slug);
    const path = hubPath(city);
    return hub && path ? [{ path, lastmod: hub.updated }] : [];
  });
  // Cities without an authored hub have a catalogue root (src/data/cityHubs.ts catalogueRoot): first published 14 Oct 2026, its copy last changed 16 Nov 2026.
  const roots = serviceableCities().filter((city) => !hasHub(city)).map((city) => ({ path: `${LOCATIONS_PATH}/${city.slug}`, lastmod: "2026-11-16" }));
  hubs.push(...roots);
  const latest = [...CITY_HUBS.map((hub) => hub.updated), ...(roots.length ? ["2026-10-14"] : [])].sort().at(-1);
  const cityEntries = [{ path: LOCATIONS_PATH, lastmod: latest }, ...hubs];
  // The guides directory and the guides built with the site. The wedding
  // garland guide follows garland publication and stays in the live
  // sitemap-garlands.xml, so it is not repeated here.
  const guideEntries = [
    { path: GUIDES_PATH, lastmod: GUIDES.map((guide) => guide.updated).sort().at(-1) },
    ...GUIDES.filter((guide) => !guide.liveSitemap).map((guide) => ({ path: guide.path, lastmod: guide.updated })),
  ];

  // A product page lists its photograph only when it was reviewed as showing
  // the product (src/data/productPhotos.ts); see src/data/imageSitemap.ts.
  const imagesFor = new Map(publicCatalogue.map((product) => [`/products/${product.slug}`, productImages(product)]));
  const urlEntries = [
    ...paths.map((path) => urlEntry(new URL(path, site).toString(), { images: imagesFor.get(path), site: site! })),
    ...[...cityEntries, ...guideEntries].map(({ path, lastmod }) => urlEntry(new URL(path, site).toString(), { lastmod, site: site! })),
  ].join("\n");

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" ${IMAGE_SITEMAP_NS}>
${urlEntries}
</urlset>
`;

  return new Response(body, {
    headers: { "content-type": "application/xml; charset=utf-8" },
  });
};
