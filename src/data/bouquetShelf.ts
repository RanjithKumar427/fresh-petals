// The bouquet shelf's opening (src/components/category/BouquetShelf.astro):
// in the default Featured view one bouquet takes the large place beside four
// others. Red Affair is the editorial choice; when it is not public, not
// available or has no reviewed product photograph, the first bouquet in the
// catalogue's order that qualifies takes its place. With fewer than five
// bouquets there is no opening to fill, and every card is ordinary.
import type { Product } from "./productCatalog";
import { isProductPhotograph } from "./productPhotos";
import { recordsFlower } from "./catalogueRange";
import imageVariants from "./imageVariants.json";
import type { FlowerKey } from "../utils/bouquetShelf";

export const PREFERRED_FEATURE = "red-affair";
const OPENING = 5;

/** A bouquet that can carry the large place: available, with a reviewed photograph that has responsive sizes. */
export function canFeature(product: Pick<Product, "slug" | "image" | "isAvailable">): boolean {
  return product.isAvailable !== false && isProductPhotograph(product) && Boolean((imageVariants as Record<string, unknown>)[product.image]);
}

/**
 * The shelf in its Featured order: the catalogue's order with the feature
 * pulled to the front once. `feature` is null when nothing qualifies or the
 * list cannot fill the opening.
 */
export function shelfOpening<T extends Pick<Product, "slug" | "image" | "isAvailable">>(products: T[], preferred = PREFERRED_FEATURE): { products: T[]; feature: string | null } {
  if (products.length < OPENING) return { products, feature: null };
  const chosen = products.find((product) => product.slug === preferred && canFeature(product)) ?? products.find(canFeature);
  if (!chosen) return { products, feature: null };
  return { products: [chosen, ...products.filter((product) => product !== chosen)], feature: chosen.slug };
}

/** The flower groups a bouquet belongs to: roses and/or lilies, else "mixed" (neither recorded). */
export function flowerKeys(product: Pick<Product, "flowerTypes">): FlowerKey[] {
  const keys: FlowerKey[] = [];
  if (recordsFlower(product, "roses")) keys.push("roses");
  if (recordsFlower(product, "lilies")) keys.push("lilies");
  return keys.length ? keys : ["mixed"];
}
