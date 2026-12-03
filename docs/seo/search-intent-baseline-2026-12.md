# Search intent baseline, 3 December 2026

The pre-release baseline for the search-intent release (`search-intents-2026-12.md`). It was read in the Search Console interface on 3 Dec 2026 for the `sc-domain:onlyfreshpetals.in` property. Only aggregates are recorded here; no raw export is kept in the repository.

- **Period:** 3–30 Nov 2026, 28 complete days, ending before the release. The default "last 28 days" view was not used because it can include partial recent days.
- **Filters:** Search type Web, country India.
- **Production during the period:** releases up to `ce06bc7`, published 2 Dec 2026, so the release itself is not included.

## Totals

| Clicks | Impressions | CTR | Average position |
|---:|---:|---:|---:|
| 56 | 2,660 | 2.1% | 16.4 |

The interface listed 374 queries, which together account for 15 clicks and 1,530 impressions. The rest belong to queries that Search Console withholds. So the family rows below cover about 58% of impressions and 27% of clicks.

## Intent families

Queries were grouped with `scripts/seo/report.mjs` `intentFamily()`. Average position is weighted by impressions.

| Family | Queries | Clicks | Impressions | CTR | Avg. position | Page that answered most of it |
|---|---:|---:|---:|---:|---:|---|
| Fresh flowers (mostly "flower box") | 44 | 1 | 373 | 0.3% | 21.0 | `/categories/flowerbox` (237 impressions, position 11.8); the `gift-flower-box` product page had 37 |
| Pooja flowers (mostly jasmine) | 69 | 8 | 291 | 2.7% | 24.8 | `/categories/pooja-flowers`: 143 impressions for jasmine queries, position 11.7, 6 clicks |
| Wedding garlands (mostly lotus) | 62 | 2 | 287 | 0.7% | 14.1 | `/categories/garlands/lotus` (254 impressions on the page) |
| Brand | 8 | 0 | 162 | 0% | 5.5 | `/reviews` |
| Other flower queries | 61 | 2 | 123 | 1.6% | 24.3 | — |
| Bouquet choice | 43 | 0 | 87 | 0% | 41.4 | `/categories/bouquets` page total: 8 impressions, position 43.5 |
| City delivery | 36 | 0 | 54 | 0% | 70.4 | Mostly Chandigarh and Mumbai queries |
| Repeat deliveries | 21 | 0 | 52 | 0% | 25.4 | "flower subscription bangalore": 17 impressions, position 26.2 |
| Birthday or anniversary | 3 | 0 | 11 | 0% | 73.8 | — |
| Vehicle flowers | 1 | 0 | 1 | 0% | 8.0 | — |
| Business gifting | 0 | 0 | 0 | — | — | — |
| Pickup or 2-hour (Bengaluru) | 0 | 0 | 0 | — | — | — |

## Bengaluru

- **Page performance:** `/locations/bengaluru` had 36 impressions at average position 43.1.
- **Where it ranks well:** for "near me" queries, at positions 6–11, for example fresh flower garland, jasmine, gajra, pooja flower shop, and flower garland for car.
- **Where it ranks poorly:** for head terms naming the city, at positions 70–77, for example "flowers bangalore online" and "order flowers online bangalore".
- **URL Inspection:** the page is indexed. Google last crawled it on 24 Nov 2026 as Googlebot smartphone, and its selected canonical is the declared one. It was found through `sitemap.xml`, with **no referring page detected**.

## Indexing

| Status | Pages |
|---|---:|
| Indexed | 69 |
| Discovered – currently not indexed | 326 |
| Page with redirect | 7 |
| Excluded by noindex | 5 |
| Blocked by robots.txt | 2 |
| Not found (404) | 1 |
| Alternate page with proper canonical | 1 |

**Discovered but not indexed:**
- 55 of the 59 city pages, plus `/locations`. The four indexed cities are Bengaluru, Hyderabad, Mumbai and Chandigarh.
- `/categories/garlands/rose` and `/categories/garlands/tuberose`.
- `/occasions/birthday`, `/occasions/anniversary` and `/categories/hand-tied-bouquets`.
- The wedding garland guide.
- 227 product pages.

The other priority pages are indexed: bouquets, All Flowers, garlands and lotus, car decoration, pooja flowers, subscriptions and corporate gifting.

**Trailing-slash URLs:** two appeared in the page report, `/occasions/housewarming/` (13 impressions) and `/categories/pet-friendly/` (1). Production now redirects both to the URL without the slash (a 307 from Cloudflare's static-asset handling, with the canonical tag naming the clean URL), and city aliases with a permanent redirect (`/locations/bangalore` to `/locations/bengaluru`; Vizag and Mysore likewise), so no change is needed. The rendered audit checks these redirects when it runs against the Worker.

## What the release does with this

- **Discovery:** before the release, a city page on the shared template linked to no collection URL that crawlers may follow. Its only shopping links went to `/locations/<city>/shop?…`, which robots.txt disallows. Every city page now links to the canonical bouquet, garland, pooja, car-decoration, birthday, anniversary, All Flowers and subscription pages. Each of the 59 city pages therefore links `/occasions/birthday` and `/occasions/anniversary`, and the corporate page links `/categories/hand-tied-bouquets`. That makes those URLs discoverable by crawling, not only from the sitemap.
- **Overlap:** no case needed resolving among the priority pages. Each family checked (box, jasmine, lotus) is answered mostly by one collection, and the product pages it also shows have far fewer impressions.

## Not measured here

- The Search Console API query-by-page export (`query-pages.csv`); the interface's page filter was used instead, for the checks above only.
- GA4 referrals and enquiry events.
- The assistant benchmark (`assistant-benchmark.md`), which still has no independent run.
- Ranking changes need complete post-release periods. Compare a full 28-day period after release with this one, using `scripts/seo/report.mjs`.
