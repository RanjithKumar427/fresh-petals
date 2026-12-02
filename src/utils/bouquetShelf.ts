// The bouquet shelf (/categories/bouquets): one list of every public bouquet,
// each once, narrowed by flower, occasion, colour and budget and sorted by
// Featured or name. The same rules run in the HTML (BouquetShelf.astro) and
// in the browser, so counts and results agree.
//
// The selection lives in the fragment, like every other shop filter
// (src/utils/shopFilters.ts): /categories/bouquets#flower=roses&colour=red.
// Older addresses keep working: #roses, #lilies and #mixed (the former
// group anchors) read as that flower, and an older ?occasion=… query is
// moved to the fragment by the page script.
import { FILTER_GROUPS, parseShopFilters, type FilterKey, type ShopFilterState } from "./shopFilters";

/** The flower groups (src/data/catalogueRange.ts BOUQUET_FLOWER_GROUPS ids). */
export const FLOWER_KEYS = ["roses", "lilies", "mixed"] as const;
export type FlowerKey = (typeof FLOWER_KEYS)[number];
export type ShelfSort = "featured" | "name";
export type ShelfGroup = FilterKey | "flower";
export const SHELF_GROUPS: readonly ShelfGroup[] = ["flower", ...FILTER_GROUPS];
export type ShelfState = ShopFilterState & { flower: FlowerKey[]; sort: ShelfSort };
export type ShelfItem = { flowers: string[]; occasions: string[]; colours: string[]; budget: string | null };

const isFlower = (value: string): value is FlowerKey => (FLOWER_KEYS as readonly string[]).includes(value);
const SHELF_PARAMS = [...FILTER_GROUPS, "for", "flower", "sort"];

/** An in-page anchor that names a flower group (#roses), or null. */
export function flowerAnchor(hash: string): FlowerKey | null {
  const id = hash.replace(/^#/, "");
  return isFlower(id) ? id : null;
}

/** The selection in a fragment or query string. Unknown values are dropped. */
export function parseShelfState(params: URLSearchParams): ShelfState {
  const flower = [...new Set((params.get("flower") ?? "").split(",").map((value) => value.trim().toLowerCase()).filter(isFlower))];
  return { ...parseShopFilters(params), flower, sort: params.get("sort") === "name" ? "name" : "featured" };
}

/** Where the selection is read from: the fragment (or a flower anchor), else an older query link. */
export function shelfStateFrom(location: { search: string; hash: string }): ShelfState {
  const anchor = flowerAnchor(location.hash);
  if (anchor) return { ...emptyShelfState(), flower: [anchor] };
  const fragment = new URLSearchParams(location.hash.replace(/^#/, ""));
  return parseShelfState(SHELF_PARAMS.some((key) => fragment.has(key)) ? fragment : new URLSearchParams(location.search));
}

export const emptyShelfState = (): ShelfState => ({ occasion: [], budget: [], colour: [], flower: [], intent: null, sort: "featured" });

/** True when any facet is selected. */
export const isFiltered = (state: ShelfState) => SHELF_GROUPS.some((group) => state[group].length > 0);

/** The feature keeps its large place only in the unfiltered Featured view. */
export const showsFeature = (state: ShelfState) => !isFiltered(state) && state.sort === "featured";

/** The shelf's address for a selection; `path` may carry a non-filter query. */
export function shelfUrl(path: string, state: ShelfState): string {
  const params = new URLSearchParams();
  for (const group of ["flower", ...FILTER_GROUPS] as const) if (state[group].length) params.set(group, state[group].join(","));
  if (state.intent) params.set("for", state.intent);
  if (state.sort === "name") params.set("sort", "name");
  const clean = path.replace(/(.)\/+(?=$|\?)/, "$1");
  return clean + (params.size ? `#${params}` : "");
}

/** A query string without filter parameters ("" or "?utm_source=…"). */
export function withoutShelfQuery(search: string): string {
  const params = new URLSearchParams(search);
  for (const key of SHELF_PARAMS) params.delete(key);
  return params.size ? `?${params}` : "";
}

const valuesOf = (item: ShelfItem, group: ShelfGroup): string[] =>
  group === "flower" ? item.flowers : group === "occasion" ? item.occasions : group === "colour" ? item.colours : item.budget ? [item.budget] : [];

/** OR within a facet, AND between facets; `except` leaves one facet out (for its own counts). */
export function matchesShelf(item: ShelfItem, state: ShelfState, except?: ShelfGroup): boolean {
  return SHELF_GROUPS.every((group) => group === except || !state[group].length || state[group].some((value) => valuesOf(item, group).includes(value)));
}

/** How many items an option would show, with every other facet applied. */
export function optionCount(items: ShelfItem[], state: ShelfState, group: ShelfGroup, value: string): number {
  return items.filter((item) => matchesShelf(item, state, group) && valuesOf(item, group).includes(value)).length;
}

export function toggleShelf(state: ShelfState, group: ShelfGroup, value: string): ShelfState {
  const current = state[group] as string[];
  const next = current.includes(value) ? current.filter((key) => key !== value) : [...current, value];
  return { ...state, [group]: next } as ShelfState;
}

/** A budget selection on a list where nothing carries a price band is ignored (as on every other list). */
export function withoutUnpricedShelfBudget(state: ShelfState, items: Pick<ShelfItem, "budget">[]): ShelfState {
  return state.budget.length && !items.some((item) => item.budget) ? { ...state, budget: [] } : state;
}

export type { ShopFilterState };
