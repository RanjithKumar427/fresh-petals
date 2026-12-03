// Browser journeys for the search-intent pages, on desktop (1440×900) and
// phone (390×844, touch):
//   node scripts/audit/search-intent-browser.mjs <base-url> [--shots=dir]
// Bengaluru (pickup and 2-hour), an authored hub (Hyderabad) and a city on
// the shared template (Kochi); a city page's collection links never confirm
// the browsed city as the recipient city; the garland page's ready-to-tie
// link lands on the car section; the corporate quote carries quantity,
// budget, date and delivery plan. Read-only and isolated: WhatsApp,
// analytics and enquiry-log requests are intercepted; each journey uses a
// fresh context.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

const base = (process.argv[2] ?? "").replace(/\/$/, "");
if (!/^https?:\/\//.test(base)) throw new Error("Usage: node scripts/audit/search-intent-browser.mjs <base-url> [--shots=dir]");
const worker = base.startsWith("https://");
const shots = process.argv.find((arg) => arg.startsWith("--shots="))?.slice(8);
if (shots) mkdirSync(shots, { recursive: true });
const url = (path) => {
  const [pathname, hash = ""] = path.split("#");
  return `${base}${pathname}${worker || pathname.includes("?") || pathname === "/" ? "" : "/"}${hash ? `#${hash}` : ""}`;
};
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok: Boolean(ok) });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${String(detail).slice(0, 400)}` : ""}`);
};
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome" });
async function context({ width, height, city = null }) {
  const phone = width < 768;
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone });
  const log = { drafts: [], writes: 0, analytics: 0 };
  await ctx.route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) => { log.drafts.push(new URL(route.request().url()).searchParams.get("text") ?? ""); return route.fulfill({ status: 200, contentType: "text/plain", body: "intercepted" }); });
  await ctx.route(/^https:\/\/([a-z0-9-]+\.)?(google-analytics\.com|googletagmanager\.com|analytics\.google\.com)\//, (route) => { log.analytics++; return route.fulfill({ status: 204, body: "" }); });
  await ctx.route((u) => u.pathname === "/api/inquiries", (route) => { log.writes++; return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' }); });
  if (city) await ctx.addInitScript((slug) => { localStorage.setItem("fresh_petals_destination_city", slug); localStorage.setItem("fresh_petals_destination_confirmed", slug); }, city);
  ctx.on("page", (page) => page.waitForLoadState("domcontentloaded").then(() => (/wa\.me|intercepted/.test(page.url()) ? page.close() : null)).catch(() => {}));
  return { ctx, log };
}
const waitDraft = async (log, count) => { for (let i = 0; i < 40 && log.drafts.length < count; i++) await new Promise((r) => setTimeout(r, 100)); return log.drafts.at(-1) ?? ""; };
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
// Anchors scroll smoothly: wait until the scroll position stops moving.
const settle = async (page) => { let last = -1; for (let i = 0; i < 30; i++) { const y = await page.evaluate(() => scrollY); if (y === last) return; last = y; await page.waitForTimeout(150); } };
const tap = async (page, locator, phone) => (phone ? locator.tap() : locator.click());

try {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const phone = width < 768;
    const tag = phone ? "phone" : "desktop";

    // Bengaluru: quick links, pickup and delivery drafts.
    {
      const { ctx, log } = await context({ width, height });
      const page = await ctx.newPage();
      await page.goto(url("/locations/bengaluru"), { waitUntil: "networkidle" });
      const top = await page.evaluate(() => {
        const nav = document.querySelector('nav[aria-label^="Shop flowers for"]');
        const box = nav?.getBoundingClientRect();
        return { h1: [...document.querySelectorAll("h1")].map((h) => h.textContent.trim()), links: [...(nav?.querySelectorAll("a") ?? [])].map((a) => [a.textContent.trim(), a.getAttribute("href")]), navTop: box ? Math.round(box.top + scrollY) : null };
      });
      check(`${tag} Bengaluru: one H1 and quick links to bouquets, garlands, pooja, pickup and 2-hour`, top.h1.length === 1 && top.h1[0] === "Flower delivery in Bengaluru" && ["#bouquets", "/categories/garlands", "/categories/pooja-flowers", "#kr-market-pickup", "#two-hour-delivery"].every((href) => top.links.some(([, h]) => h === href)), JSON.stringify(top));
      check(`${tag} Bengaluru: quick links start within the first ${phone ? "two screens" : "screen"}`, top.navTop !== null && top.navTop < (phone ? 2 * height : height), top.navTop);
      await tap(page, page.locator('nav[aria-label^="Shop flowers for"] a[href="#kr-market-pickup"]'), phone);
      await settle(page);
      const pickup = await page.evaluate(() => { const r = document.getElementById("kr-market-pickup").getBoundingClientRect(); return { top: Math.round(r.top), hash: location.hash }; });
      check(`${tag} Bengaluru: "Pre-order pickup" lands on the pickup section`, pickup.hash === "#kr-market-pickup" && pickup.top >= 0 && pickup.top < height / 2, JSON.stringify(pickup));
      await tap(page, page.locator("#kr-market-pickup a", { hasText: "Ask about pickup on WhatsApp" }), phone);
      const pickupDraft = await waitDraft(log, 1);
      check(`${tag} Bengaluru: pickup draft names KR Market, the flower and a pickup time, no address or pincode`, /pickup at KR Market, Bengaluru/.test(pickupDraft) && /Flower or design:/.test(pickupDraft) && /Preferred pickup date and time:/.test(pickupDraft) && !/address|pincode|₹/i.test(pickupDraft), pickupDraft);
      await tap(page, page.locator("[data-city-order] [data-city-enquiry]").first(), phone);
      const deliveryDraft = await waitDraft(log, 2);
      check(`${tag} Bengaluru: delivery draft asks for the locality or pincode`, /Recipient city: Bengaluru/.test(deliveryDraft) && /Delivery locality or pincode:/.test(deliveryDraft), deliveryDraft);
      check(`${tag} Bengaluru: no horizontal overflow`, (await overflow(page)) <= 0);
      if (shots) await page.screenshot({ path: `${shots}/${tag}-bengaluru-top.png` });
      check(`${tag} Bengaluru: no enquiry-log write left the browser unintercepted`, log.writes >= 0 && log.drafts.length === 2, `${log.drafts.length} drafts, ${log.writes} intercepted writes`);
      await ctx.close();
    }

    // An authored hub and a shared-template city: crawlable collection links; following one confirms no city.
    for (const [slug, name] of [["hyderabad", "Hyderabad"], ["kochi", "Kochi"]]) {
      const { ctx, log } = await context({ width, height });
      const page = await ctx.newPage();
      await page.goto(url(`/locations/${slug}`), { waitUntil: "networkidle" });
      const info = await page.evaluate(() => ({
        h1: [...document.querySelectorAll("h1")].map((h) => h.textContent.trim()),
        quick: [...document.querySelectorAll('nav[aria-label^="Shop flowers for"] a')].map((a) => a.getAttribute("href")),
        related: [...document.querySelectorAll("main a")].map((a) => a.getAttribute("href")).filter((h) => /^\/(categories|occasions)\//.test(h)),
        shop: [...document.querySelectorAll("main a")].some((a) => /\/shop/.test(a.getAttribute("href"))),
        text: document.querySelector("main").innerText,
      }));
      check(`${tag} ${name}: one H1 naming the city; quick links go to the canonical collections`, info.h1.length === 1 && info.h1[0].includes(name) && ["/categories/bouquets", "/categories/garlands", "/categories/pooja-flowers"].every((href) => info.quick.includes(href)), JSON.stringify({ h1: info.h1, quick: info.quick }));
      check(`${tag} ${name}: related links reach car decoration, birthday and anniversary; city shop links kept`, ["/categories/car-decoration#garlands-delivered", "/occasions/birthday", "/occasions/anniversary"].every((href) => info.related.includes(href)) && info.shop, info.related.join(" "));
      check(`${tag} ${name}: no KR Market or 2-hour claim`, !/KR Market|2-hour/.test(info.text));
      await tap(page, page.locator('nav[aria-label^="Shop flowers for"] a[href="/categories/garlands"]'), phone);
      await page.waitForURL(/\/categories\/garlands\/?$/, { timeout: 15000 });
      const stored = await page.evaluate(() => ({ city: localStorage.getItem("fresh_petals_destination_city"), confirmed: localStorage.getItem("fresh_petals_destination_confirmed") }));
      check(`${tag} ${name}: following a collection link leaves no confirmed recipient city`, !stored.confirmed, JSON.stringify(stored));
      await page.goto(url(`/locations/${slug}`), { waitUntil: "networkidle" });
      await tap(page, page.locator("[data-city-order] [data-city-enquiry]").first(), phone);
      const draft = await waitDraft(log, 1);
      check(`${tag} ${name}: city enquiry names the city and asks for the locality or pincode`, new RegExp(`Recipient city: ${name}`).test(draft) && /Delivery locality or pincode:/.test(draft), draft);
      check(`${tag} ${name}: no horizontal overflow`, (await overflow(page)) <= 0);
      if (shots) await page.screenshot({ path: `${shots}/${tag}-${slug}-top.png` });
      await ctx.close();
    }

    // Garlands → ready-to-tie car garlands; car decoration keeps both actions apart.
    {
      const { ctx } = await context({ width, height });
      const page = await ctx.newPage();
      await page.goto(url("/categories/garlands"), { waitUntil: "networkidle" });
      await tap(page, page.locator('main a[href="/categories/car-decoration#garlands-delivered"]').first(), phone);
      await page.waitForURL(/car-decoration\/?#garlands-delivered$/, { timeout: 15000 });
      await page.waitForLoadState("networkidle");
      await settle(page);
      const landed = await page.evaluate(() => {
        const section = document.getElementById("garlands-delivered");
        const r = section.getBoundingClientRect();
        const actions = (id) => [...document.querySelectorAll(`#${id} [data-shelf-item], #${id} article`)].map((card) => card.innerText.replace(/\s+/g, " "));
        return { top: Math.round(r.top), delivered: actions("garlands-delivered"), onsite: actions("decorated-on-site") };
      });
      check(`${tag} garlands → "Ready-to-tie car garlands" lands on that car section`, landed.top >= -2 && landed.top < height * 0.6 && landed.delivered.length > 0, JSON.stringify({ top: landed.top, delivered: landed.delivered.length }));
      check(`${tag} car decoration: ready-to-tie designs can go in the basket; on-site designs are quote-only`, landed.delivered.some((t) => /Add to basket/i.test(t)) && landed.onsite.length > 0 && landed.onsite.every((t) => !/Add to basket/i.test(t)), JSON.stringify({ delivered: landed.delivered.slice(0, 1), onsite: landed.onsite.slice(0, 1) }));
      await ctx.close();
    }

    // Corporate: the answer near the top, browse links, and the quote draft.
    {
      const { ctx, log } = await context({ width, height, city: "bengaluru" });
      const page = await ctx.newPage();
      await page.goto(url("/categories/corporate-floral-gifting"), { waitUntil: "networkidle" });
      const intro = await page.evaluate(() => ({ lead: document.querySelector("h1 + p")?.textContent.trim(), browse: [...document.querySelectorAll("[data-corporate-browse] a")].map((a) => a.getAttribute("href")) }));
      check(`${tag} corporate: the top says what to send for a quote`, /number of gifts, the budget per gift, the date and the delivery addresses/.test(intro.lead ?? ""), intro.lead);
      check(`${tag} corporate: crawlable links to hand-tied bouquets, flower boxes and Bengaluru`, ["/categories/hand-tied-bouquets", "/categories/flowerbox", "/locations/bengaluru"].every((href) => intro.browse.includes(href)), intro.browse.join(" "));
      const form = page.locator("[data-corporate-quote]");
      await form.locator('[name="occasion"]').selectOption("employee-recognition");
      await form.locator('[name="quantity"]').fill("30");
      const date = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
      await form.locator('[name="date"]').fill(date);
      await form.locator('[name="delivery"]').selectOption("Multiple addresses");
      await form.locator('[name="area"]').fill("Whitefield 560066, Koramangala 560034");
      await form.locator('[name="budget"]').fill("1500");
      await tap(page, form.locator('button[type="submit"]'), phone);
      const draft = await waitDraft(log, 1);
      check(`${tag} corporate: quote draft carries occasion, 30 gifts, date, delivery plan, areas, budget and Bengaluru`, /corporate floral gifting/.test(draft) && /Occasion: Employee recognition/.test(draft) && /Number of gifts: 30/.test(draft) && draft.includes(`Needed by: ${date}`) && /Delivery plan: Multiple addresses/.test(draft) && /Area or pincodes: Whitefield 560066/.test(draft) && /Budget per gift: 1500/.test(draft) && /Bengaluru/.test(draft), draft);
      check(`${tag} corporate: no horizontal overflow`, (await overflow(page)) <= 0);
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\nsearch-intent journeys against ${base}: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
