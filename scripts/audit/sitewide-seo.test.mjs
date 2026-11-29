import assert from "node:assert/strict";
import { test } from "node:test";
import { sourceLoader } from "./source-loader.mjs";

const load = sourceLoader();
const { productCatalog } = load("src/data/productCatalog.ts");
const { bouquetRange } = load("src/data/catalogueRange.ts");
const { categoryProducts } = load("src/data/categoryPages.ts");
const { collectionGroups, indexableCategorySlugs, productCollections, relatedCollectionLinks } = load("src/data/collectionNavigation.ts");

test("the collection directory covers every product without using tag aliases", () => {
  const links = collectionGroups(productCatalog).flatMap(({ links }) => links);
  const paths = links.map(({ href }) => href);
  assert.equal(new Set(paths).size, paths.length);
  assert(paths.includes("/categories/corporate-floral-gifting"));
  const listed = new Set(bouquetRange(productCatalog).map((product) => product.slug));
  const canonical = new Set(indexableCategorySlugs(productCatalog));
  for (const path of paths) {
    const slug = path.split("/").at(-1);
    if (slug === "bouquets" || slug === "corporate-floral-gifting") continue;
    assert(canonical.has(slug), path);
    const { primary, related } = categoryProducts(slug, productCatalog);
    [...primary, ...related.flatMap((section) => section.products)].forEach((product) => listed.add(product.slug));
  }
  for (const product of productCatalog) assert(listed.has(product.slug), product.slug);
  assert(!paths.includes("/categories/diy"));
  assert(!canonical.has("plants-succulents"));
  const plants = categoryProducts("plants-and-succulents", productCatalog).primary;
  for (const product of categoryProducts("plants-succulents", productCatalog).primary) assert(plants.includes(product));
  assert(!paths.includes("/categories/flower-strings-torans"));
  assert(!paths.includes("/categories/same-day"));
});

test("empty categories stay out of discovery and product links lead to collections that list the product", () => {
  const noCars = productCatalog.filter(({ category }) => category !== "Car Decoration");
  const slugs = new Set(indexableCategorySlugs(noCars));
  const links = collectionGroups(noCars).flatMap(({ links }) => links);
  assert(!links.some(({ href }) => href === "/categories/car-decoration"));
  assert(!relatedCollectionLinks("wedding", slugs).some(({ href }) => href === "/categories/car-decoration"));

  const parents = productCollections(productCatalog);
  for (const product of productCatalog) {
    const { href } = parents.get(product.slug);
    const slug = href.split("/").at(-1);
    const collection = slug === "bouquets" ? bouquetRange(productCatalog) : categoryProducts(slug, productCatalog).primary;
    assert(collection.some(({ slug }) => slug === product.slug), `${product.slug}: ${href}`);
  }
});
