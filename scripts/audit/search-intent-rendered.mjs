// Rendered search-discovery checks for the search-intent pages
// (docs/seo/search-intents-2026-12.md), read from a served build:
//
//   node scripts/audit/search-intent-rendered.mjs <base-url>
//
// <base-url> is a local static server (dist/client), the preview Worker or
// production. Read-only: GET requests only, nothing is submitted. Checks
// robots.txt (OAI-SearchBot and Googlebot can reach the public pages; city
// shop views stay out), sitemap.xml (every serviceable city once, no
// aliases, no query URLs), and for every serviceable city page and every
// priority collection: status, self canonical on the production origin, no
// noindex, one H1 carrying the intent phrase, crawlable links to the
// collections that answer the intent, no Offer markup, quote-only cards
// without an amount, and Bengaluru-only pickup and 2-hour copy.
import { sourceLoader } from "./source-loader.mjs";

const base = (process.argv[2] ?? "http://127.0.0.1:4330").replace(/\/$/, "");
const ORIGIN = "https://onlyfreshpetals.in";
const load = sourceLoader();
const { serviceableCities, SERVICE_CITIES } = load("src/data/serviceCities.ts");

let passed = 0;
const failures = [];
const check = (ok, label) => (ok ? passed++ : failures.push(label));

const cache = new Map();
async function get(path) {
  if (!cache.has(path)) {
    cache.set(path, (async () => {
      const response = await fetch(base + path, { redirect: "manual", headers: { "user-agent": "fresh-petals-audit" } });
      return { status: response.status, location: response.headers.get("location"), text: response.status === 200 ? await response.text() : "" };
    })());
  }
  return cache.get(path);
}
// Static servers serve /x/ for /x; Workers serve /x. Try the clean path first.
async function page(path) {
  const clean = await get(path);
  if (clean.status === 200) return clean;
  if ([301, 308].includes(clean.status) && clean.location?.replace(/^https?:\/\/[^/]+/, "").replace(/\/$/, "") === path) return get(`${path}/`);
  return clean.status === 404 ? get(`${path}/`) : clean;
}

const decode = (text) => text.replace(/&amp;/g, "&").replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const strip = (html) => decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
function parse(html) {
  const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
  const head = html.slice(0, html.indexOf("</head>"));
  return {
    title: decode(head.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? ""),
    canonical: head.match(/<link rel="canonical" href="([^"]+)"/)?.[1] ?? null,
    robots: head.match(/<meta name="robots" content="([^"]+)"/)?.[1] ?? "",
    h1s: [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((match) => strip(match[1])),
    links: [...main.matchAll(/<a\b[^>]*\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((match) => ({ href: decode(match[1]), text: strip(match[2]) })),
    quick: [...(main.match(/<nav aria-label="Shop flowers for[^"]*"[^>]*>([\s\S]*?)<\/nav>/)?.[1] ?? "").matchAll(/href="([^"]+)"/g)].map((match) => decode(match[1])),
    jsonLd: [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) => match[1]),
    quoteOnlyCards: [...main.matchAll(/data-quote-only="true"[\s\S]*?data-city-card-price>([\s\S]*?)<\/p>/g)].map((match) => strip(match[1])),
    text: strip(main),
  };
}
const crawlable = (href) => href.startsWith("/") && !href.includes("?") && !/^\/(admin|api|garland-enquiry)/.test(href);
const pathOf = (href) => href.split("#")[0].replace(/\/$/, "") || "/";

// robots.txt
const robots = (await get("/robots.txt")).text;
const groups = robots.split(/\n\s*\n/).map((block) => ({ agents: [...block.matchAll(/^User-agent:\s*(.+)$/gim)].map((m) => m[1].trim().toLowerCase()), rules: [...block.matchAll(/^(Allow|Disallow):\s*(.*)$/gim)].map((m) => [m[1].toLowerCase(), m[2].trim()]) }));
for (const bot of ["oai-searchbot", "googlebot", "chatgpt-user"]) {
  const group = groups.find((g) => g.agents.includes(bot)) ?? groups.find((g) => g.agents.includes("*"));
  check(group && !group.rules.some(([kind, rule]) => kind === "disallow" && (rule === "/" || rule === "/locations" || rule === "/categories")), `robots.txt lets ${bot} reach /locations and /categories`);
}
check(/Disallow: \/locations\/\*\/shop\?/.test(robots) && /Disallow: \/categories\/\*\?/.test(robots), "robots.txt keeps city shop views and filtered collections out");
check(/Sitemap: https:\/\/onlyfreshpetals\.in\/sitemap\.xml/.test(robots), "robots.txt names the sitemap");

// sitemap.xml
// Every sitemap robots.txt names (garlands and occasions have their own).
const sitemaps = [...robots.matchAll(/^Sitemap:\s*https:\/\/onlyfreshpetals\.in(\/\S+)$/gim)].map((m) => m[1]);
check(sitemaps.length >= 1, "robots.txt names at least one sitemap");
const sitemap = (await Promise.all(sitemaps.map(async (path) => { const response = await get(path); check(response.status === 200, `${path} returns 200`); return response.text; }))).join("\n");
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const lastmod = new Map([...sitemap.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)].map((m) => [m[1], m[2]]));
check(locs.every((loc) => loc.startsWith(`${ORIGIN}/`) && !loc.includes("?") && !/\/shop\b/.test(loc)), "sitemap lists production URLs only, no query or shop URLs");
check(new Set(locs).size === locs.length, "sitemap lists each URL once");
const cities = serviceableCities();
for (const city of cities) {
  const url = `${ORIGIN}/locations/${city.slug}`;
  check(locs.filter((loc) => loc === url).length === 1, `sitemap lists ${city.slug} once`);
  check((lastmod.get(url) ?? "") >= "2026-12-03", `sitemap lastmod for ${city.slug} reflects the shared delivery copy`);
  for (const alias of city.aliases) {
    const slug = alias.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    if (slug !== city.slug) check(!locs.includes(`${ORIGIN}/locations/${slug}`), `sitemap has no alias URL ${slug}`);
  }
}
check(!SERVICE_CITIES.filter((city) => !city.serviceable).some((city) => locs.includes(`${ORIGIN}/locations/${city.slug}`)), "sitemap lists no unserviceable city");
for (const path of ["/categories/bouquets", "/categories/all-flowers", "/categories/garlands", "/categories/garlands/rose", "/categories/garlands/lotus", "/categories/garlands/tuberose", "/categories/car-decoration", "/categories/pooja-flowers", "/categories/subscriptions", "/categories/corporate-floral-gifting", "/occasions/birthday", "/occasions/anniversary"]) {
  check(locs.includes(ORIGIN + path), `sitemap lists ${path}`);
}

// Aliases and trailing slashes redirect to the one canonical city URL (served by the Worker; a static file server has no redirects).
if (base.startsWith("https://")) {
  for (const [from, to] of [["/locations/bangalore", "/locations/bengaluru"], ["/locations/vizag", "/locations/visakhapatnam"], ["/locations/mysore", "/locations/mysuru"], ["/locations/gurgaon", "/locations/gurugram"], ["/locations/bengaluru/", "/locations/bengaluru"]]) {
    const response = await get(from);
    const location = response.location?.replace(/^https?:\/\/[^/]+/, "");
    // Aliases are the Worker's own permanent redirects; a trailing slash is Cloudflare's static-asset handling (307), with the canonical tag naming the clean URL.
    const allowed = from.endsWith("/") ? [301, 307, 308] : [301, 308];
    check(allowed.includes(response.status) && location === to, `${from} redirects to ${to} (${response.status} ${location})`);
  }
}

// Every serviceable city page.
const linkTargets = new Set();
for (const city of cities) {
  const path = `/locations/${city.slug}`;
  const response = await page(path);
  check(response.status === 200, `${path} returns 200 (got ${response.status})`);
  if (response.status !== 200) continue;
  const doc = parse(response.text);
  check(!doc.links.some(({ href }) => href.startsWith("/products/") && href.includes("?")), `${path} publishes canonical product links`);
  check(doc.canonical === ORIGIN + path, `${path} canonical is itself (${doc.canonical})`);
  check(!/noindex/.test(doc.robots), `${path} is indexable`);
  check(doc.h1s.length === 1 && doc.h1s[0] === `Flower delivery in ${city.name}`, `${path} has the delivery H1 (${doc.h1s.join(" | ")})`);
  check(doc.title.startsWith(`Flower Delivery in ${city.name}`) && doc.title.endsWith(" | Fresh Petals"), `${path} title targets flower delivery (${doc.title})`);
  check(doc.text.includes(`online florist serving ${city.name}.`), `${path} explains the online florist service`);
  check(doc.quick.length >= 2 && doc.quick.every((href) => crawlable(href) || href.startsWith("#")), `${path} quick links are crawlable (${doc.quick.join(", ")})`);
  const collections = new Set(doc.links.map((link) => pathOf(link.href)).filter((href) => /^\/(categories|occasions)\//.test(href)));
  for (const needed of ["/categories/bouquets", "/categories/garlands", "/categories/pooja-flowers", "/categories/car-decoration", "/occasions/birthday", "/occasions/anniversary"]) check(collections.has(needed), `${path} links ${needed}`);
  check(doc.links.some((link) => link.href.startsWith(`/locations/${city.slug}/shop`)), `${path} keeps its city shop links`);
  check(!doc.jsonLd.some((block) => /"@type":"(Offer|AggregateOffer|Product)"/.test(block)), `${path} carries no Offer or Product markup`);
  check(doc.jsonLd.every((block) => { try { JSON.parse(block); return true; } catch { return false; } }), `${path} JSON-LD parses`);
  check(doc.quoteOnlyCards.every((price) => !/₹/.test(price)), `${path} quote-only cards show no amount`);
  const pickup = /KR Market/.test(doc.text), express = /2-hour/.test(doc.text);
  if (city.slug === "bengaluru") {
    check(pickup && express && /id="kr-market-pickup"/.test(response.text) && /id="two-hour-delivery"/.test(response.text), "Bengaluru shows KR Market pickup and the 2-hour option");
    check(/confirmed pre-orders only/.test(doc.text) && /eligible/.test(doc.text), "Bengaluru limits pickup to confirmed pre-orders and 2-hour to eligible orders");
    check(doc.title === "Flower Delivery in Bengaluru (Bangalore) | 2-Hour Options | Fresh Petals", `Bengaluru title keeps the 2-hour option (${doc.title})`);
  } else check(!pickup && !express && !/2-Hour/i.test(doc.title), `${path} makes no pickup or 2-hour claim`);
  check(/locality or pincode/.test(doc.text) && /before you pay/.test(doc.text), `${path} says what to send and what is confirmed before paying`);
  doc.links.filter((link) => crawlable(link.href)).forEach((link) => linkTargets.add(pathOf(link.href)));
}

// The delivery directory links every serviceable city page directly, and calls the curated hubs guides.
{
  const directory = await page("/locations");
  const hrefs = new Set([...directory.text.matchAll(/href="(\/locations\/[a-z-]+)"/g)].map((m) => m[1]));
  const missing = cities.filter((city) => !hrefs.has(`/locations/${city.slug}`)).map((city) => city.slug);
  check(directory.status === 200 && missing.length === 0, `/locations links all ${cities.length} city pages (missing: ${missing.join(", ")})`);
  check(/City buying guides/.test(directory.text) && !/These \d+ cities have their own page/.test(directory.text), "/locations describes the curated hubs as city buying guides");
}

// Every city's shop view (noindex by design) also publishes clean product links.
for (const city of cities) {
  const response = await page(`/locations/${city.slug}/shop`);
  if (response.status !== 200) { check(false, `/locations/${city.slug}/shop returns 200 (got ${response.status})`); continue; }
  const hrefs = [...response.text.matchAll(/href="(\/products\/[^"]*)"/g)].map((m) => decode(m[1]));
  check(hrefs.length > 0 && hrefs.every((href) => !href.includes("?")), `/locations/${city.slug}/shop publishes canonical product links (${hrefs.filter((h) => h.includes("?")).slice(0, 2).join(" ")})`);
}

// The retired jasmine listing (REQUIRE_JASMINE_REDIRECT=1 where Jasmine Malli is archived, i.e. production now):
// a 301 to the loose-jasmine enquiry on the pooja page, which exists.
if (process.env.REQUIRE_JASMINE_REDIRECT === "1") {
  const response = await get("/products/jasmine-malli");
  check(response.status === 301 && response.location?.replace(/^https?:\/\/[^/]+/, "") === "/categories/pooja-flowers#loose-jasmine", `/products/jasmine-malli redirects 301 to /categories/pooja-flowers#loose-jasmine (${response.status} ${response.location})`);
  const pooja = await page("/categories/pooja-flowers");
  check(pooja.status === 200 && /id="loose-jasmine"/.test(pooja.text), "/categories/pooja-flowers returns 200 with the #loose-jasmine anchor");
}

// Priority collections: the intent phrase in the title or H1, and the links that route the intent.
const PRIORITY = [
  { path: "/categories/bouquets", phrase: /bouquet/i, links: ["/categories/hand-tied-bouquets", "/categories/rose", "/categories/lilies", "/occasions/birthday", "/occasions/anniversary", "/locations/bengaluru"] },
  { path: "/categories/all-flowers", phrase: /fresh flowers/i, links: ["/categories/bouquets"], text: [/by the stem/i, /vase/i, /box/i] },
  { path: "/categories/garlands", phrase: /wedding garland/i, links: ["/categories/garlands/rose", "/categories/garlands/lotus", "/categories/garlands/tuberose", "/occasions/wedding", "/categories/car-decoration#garlands-delivered"], text: [/poola mala/i, /varmala/i, /jaimala/i, /matching pair/i, /design code/i] },
  { path: "/categories/car-decoration", phrase: /car (gajamala|decoration)/i, links: ["#garlands-delivered", "#decorated-on-site"], text: [/ready to tie/i, /on site/i, /new car pooja garland/i] },
  { path: "/categories/pooja-flowers", phrase: /pooja flowers/i, links: ["/categories/floral-torans-and-strings", "/categories/jasmine", "/categories/subscriptions", "/categories/car-decoration#garlands-delivered"], text: [/puja/i, /mallige/i, /gajra/i] },
  { path: "/categories/subscriptions", phrase: /subscription/i, links: ["/categories/jasmine", "/categories/pooja-flowers"], text: [/how often/i] },
  { path: "/categories/corporate-floral-gifting", phrase: /corporate/i, links: ["/categories/hand-tied-bouquets", "/categories/flowerbox", "/locations/bengaluru"], text: [/bulk bouquets for employees/i, /client appreciation/i, /budget per gift/i, /delivery addresses/i] },
  { path: "/locations/vijayawada", phrase: /poola mala/i, links: ["/categories/garlands"], text: [/poola dandalu/i] },
];
for (const { path, phrase, links, text = [] } of PRIORITY) {
  const response = await page(path);
  check(response.status === 200, `${path} returns 200`);
  if (response.status !== 200) continue;
  const doc = parse(response.text);
  check(doc.canonical === ORIGIN + path && !/noindex/.test(doc.robots), `${path} canonical and indexable`);
  check(doc.h1s.length === 1, `${path} has one H1 (${doc.h1s.length})`);
  check(phrase.test(doc.title) || phrase.test(doc.h1s[0] ?? ""), `${path} carries the intent phrase in the title or H1`);
  for (const href of links) check(doc.links.some((link) => link.href === href), `${path} links ${href}`);
  for (const pattern of text) check(pattern.test(doc.text), `${path} answers ${pattern}`);
  check(!doc.jsonLd.some((block) => /"@type":"(Offer|AggregateOffer)"/.test(block)), `${path} carries no Offer markup`);
  doc.links.filter((link) => crawlable(link.href)).forEach((link) => linkTargets.add(pathOf(link.href)));
}

// Every crawlable link target from these pages resolves and is indexable.
// City shop views are noindex by design (robots.txt and their own meta); they are followed for shoppers, not search.
for (const target of [...linkTargets].filter((href) => /^\/(categories|occasions|guides|locations)(\/|$)/.test(href) && !/^\/locations\/[^/]+\/shop$/.test(href))) {
  const response = await page(target);
  check(response.status === 200, `link target ${target} returns 200 (got ${response.status})`);
  if (response.status === 200) check(!/noindex/.test(parse(response.text).robots) || process.env.ALLOW_NOINDEX?.split(",").includes(target), `link target ${target} is indexable`);
}

console.log(`search-intent rendered checks against ${base}: ${passed}/${passed + failures.length} passed; ${cities.length} city pages, ${linkTargets.size} link targets`);
for (const failure of failures) console.log(`  FAIL ${failure}`);
process.exit(failures.length ? 1 : 0);
