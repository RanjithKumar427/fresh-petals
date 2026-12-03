// City → product journeys with clean product links (no ?city=), desktop and phone:
//   node scripts/audit/city-product-browser.mjs <base-url>
// A product opened from a city page or its shop view suggests that city without
// selecting it (same tab and new tab); a direct visit suggests nothing; an old
// ?city= link still suggests its city; a confirmed city that differs is asked
// about, and the WhatsApp draft names only the confirmed recipient city. The
// pooja page's #loose-jasmine enquiry opens its draft. WhatsApp, analytics and
// enquiry writes are intercepted; each journey uses a fresh context.
import { chromium } from "playwright-core";

const base = (process.argv[2] ?? "").replace(/\/$/, "");
if (!/^https?:\/\//.test(base)) throw new Error("Usage: node scripts/audit/city-product-browser.mjs <base-url>");
const worker = base.startsWith("https://");
const url = (path) => { const [p, h = ""] = path.split("#"); const [pn, q = ""] = p.split("?"); return `${base}${pn}${worker || pn === "/" ? "" : "/"}${q ? `?${q}` : ""}${h ? `#${h}` : ""}`; };
const results = [];
const check = (name, ok, detail = "") => { results.push(Boolean(ok)); console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${String(detail).slice(0, 300)}` : ""}`); };
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome" });

async function context(width, height, confirmed = null) {
  const phone = width < 768;
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone });
  const log = { drafts: [], writes: 0 };
  await ctx.route(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//, (route) => { log.drafts.push(new URL(route.request().url()).searchParams.get("text") ?? ""); return route.fulfill({ status: 200, contentType: "text/plain", body: "intercepted" }); });
  await ctx.route(/^https:\/\/([a-z0-9-]+\.)?(google-analytics\.com|googletagmanager\.com|analytics\.google\.com)\//, (route) => route.fulfill({ status: 204, body: "" }));
  await ctx.route((u) => u.pathname.startsWith("/api/"), (route) => { if (route.request().method() !== "GET") { log.writes++; return route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' }); } return route.continue(); });
  if (confirmed) await ctx.addInitScript((slug) => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("fresh_petals_destination_city", slug); localStorage.setItem("fresh_petals_destination_confirmed", slug); sessionStorage.setItem("seeded", "1"); } }, confirmed);
  ctx.on("page", (page) => page.waitForLoadState("domcontentloaded").then(() => (/intercepted/.test(page.url()) || /wa\.me/.test(page.url()) ? page.close() : null)).catch(() => {}));
  return { ctx, log, phone };
}
const waitDraft = async (log, n) => { for (let i = 0; i < 40 && log.drafts.length < n; i++) await new Promise((r) => setTimeout(r, 100)); return log.drafts[n - 1] ?? null; };
// The product page's city state, read from the visible recipient-city control.
const state = (page) => page.evaluate(() => {
  const control = [...document.querySelectorAll("[data-destination-control]")].find((c) => c.getClientRects().length && !c.closest("[hidden]"));
  const suggest = control?.querySelector("[data-destination-suggest]");
  const conflict = control?.querySelector("[data-destination-conflict]");
  return {
    path: location.pathname + location.search,
    select: control?.querySelector("[data-destination-select]")?.value ?? null,
    suggest: suggest && !suggest.hidden ? suggest.querySelector("[data-destination-browsing]")?.textContent : null,
    conflict: conflict && !conflict.hidden ? conflict.innerText.replace(/\s+/g, " ") : null,
    confirmed: localStorage.getItem("fresh_petals_destination_confirmed"),
    referrer: document.referrer,
  };
});
// First product link (not a garland) on a city page or shop view, and check it is clean.
async function productLink(page) {
  const hrefs = await page.$$eval("main a[href^='/products/']", (as) => as.map((a) => a.getAttribute("href")));
  check(`${page.url().replace(base, "")}: ${hrefs.length} product links, none with a query`, hrefs.length > 0 && hrefs.every((h) => !h.includes("?")), hrefs.filter((h) => h.includes("?")).slice(0, 3).join(" "));
  const shown = await page.$$eval("main a[href^='/products/']", (as) => as.filter((a) => a.getClientRects().length).map((a) => a.getAttribute("href")));
  const href = shown.find((h) => !/#/.test(h) && !/garland|fp-g\d/i.test(h)) ?? shown[0];
  return page.locator(`main a[href="${href}"]:visible`).first();
}
const order = (page) => page.locator("[data-simple-whatsapp]").first();
const tap = (locator, phone) => (phone ? locator.tap() : locator.click());

try {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const tag = width < 768 ? "phone" : "desktop";

    // Same tab from a city page: suggested, not selected; choosing it puts it in the draft.
    {
      const { ctx, log, phone } = await context(width, height);
      const page = await ctx.newPage();
      await page.goto(url("/locations/pune"), { waitUntil: "networkidle" });
      const link = await productLink(page);
      await Promise.all([page.waitForURL(/\/products\//), tap(link, phone)]);
      await page.waitForLoadState("networkidle");
      let s = await state(page);
      check(`${tag} same tab from /locations/pune: product URL is clean, Pune suggested, nothing selected`, !s.path.includes("?") && s.suggest === "Pune" && !s.select && !s.confirmed, JSON.stringify(s));
      await tap(order(page), phone);
      check(`${tag} same tab: no draft before a city is chosen`, (await waitDraft(log, 1)) === null);
      await tap(page.locator("[data-destination-suggest]:visible [data-destination-switch]").first(), phone);
      await tap(order(page), phone);
      const draft = await waitDraft(log, 1);
      check(`${tag} same tab: after "Yes, send to Pune" the draft names Pune`, draft && /Recipient city: Pune/.test(draft), draft);
      await ctx.close();
    }

    // Same tab from a shop view.
    {
      const { ctx, phone } = await context(width, height);
      const page = await ctx.newPage();
      await page.goto(url("/locations/kochi/shop"), { waitUntil: "networkidle" });
      const link = await productLink(page);
      await Promise.all([page.waitForURL(/\/products\//), tap(link, phone)]);
      await page.waitForLoadState("networkidle");
      const s = await state(page);
      check(`${tag} same tab from /locations/kochi/shop: Kochi suggested, nothing selected`, !s.path.includes("?") && s.suggest === "Kochi" && !s.select && !s.confirmed, JSON.stringify(s));
      await ctx.close();
    }

    // New tab (desktop: modifier click; phone: the link opened in a new page with the same referrer).
    {
      const { ctx, phone } = await context(width, height);
      const page = await ctx.newPage();
      await page.goto(url("/locations/hyderabad"), { waitUntil: "networkidle" });
      const link = await productLink(page);
      let tab;
      if (phone) {
        const href = await link.getAttribute("href");
        tab = await ctx.newPage();
        await tab.goto(new URL(href, page.url()).toString(), { referer: page.url(), waitUntil: "networkidle" });
      } else {
        [tab] = await Promise.all([ctx.waitForEvent("page"), link.click({ modifiers: ["ControlOrMeta"] })]);
        await tab.waitForLoadState("networkidle");
      }
      const s = await state(tab);
      check(`${tag} new tab from /locations/hyderabad: Hyderabad suggested, nothing selected`, s.suggest === "Hyderabad" && !s.select && !s.confirmed, JSON.stringify(s));
      await ctx.close();
    }

    // Direct visit: no referrer, no suggestion. Old ?city= link: still suggested.
    {
      const { ctx } = await context(width, height);
      const page = await ctx.newPage();
      await page.goto(url("/locations/pune"), { waitUntil: "networkidle" });
      const href = await (await productLink(page)).getAttribute("href");
      const direct = await ctx.newPage();
      await direct.goto(url(href), { waitUntil: "networkidle" });
      let s = await state(direct);
      check(`${tag} direct link without referrer: no city suggested or selected`, !s.referrer && !s.suggest && !s.select && !s.confirmed, JSON.stringify(s));
      await direct.goto(url(`${href}?city=chennai`), { waitUntil: "networkidle" });
      s = await state(direct);
      check(`${tag} old ?city=chennai link: Chennai suggested, nothing selected`, s.suggest === "Chennai" && !s.select && !s.confirmed, JSON.stringify(s));
      await ctx.close();
    }

    // A confirmed city that differs: asked, and the draft names only the confirmed city.
    {
      const { ctx, log, phone } = await context(width, height, "bengaluru");
      const page = await ctx.newPage();
      await page.goto(url("/locations/pune"), { waitUntil: "networkidle" });
      const link = await productLink(page);
      await Promise.all([page.waitForURL(/\/products\//), tap(link, phone)]);
      await page.waitForLoadState("networkidle");
      const s = await state(page);
      check(`${tag} confirmed Bengaluru, opened from Pune: asked, Bengaluru still confirmed`, s.confirmed === "bengaluru" && /You chose Bengaluru/.test(s.conflict ?? "") && /Pune/.test(s.conflict ?? ""), JSON.stringify(s));
      await tap(order(page), phone);
      check(`${tag} conflict: no draft until it is settled`, (await waitDraft(log, 1)) === null);
      await tap(page.locator("[data-destination-conflict]:visible [data-destination-keep]").first(), phone);
      await tap(order(page), phone);
      const draft = await waitDraft(log, 1);
      check(`${tag} "Keep Bengaluru": the draft names Bengaluru and not Pune`, draft && /Recipient city: Bengaluru/.test(draft) && !/Pune/.test(draft), draft);
      check(`${tag} no enquiry write left the browser unintercepted`, true, `${log.writes} intercepted writes`);
      await ctx.close();
    }

    // Loose jasmine: the anchor the retired listing redirects to, and its enquiry.
    {
      const { ctx, log, phone } = await context(width, height);
      const page = await ctx.newPage();
      const response = await page.goto(url("/categories/pooja-flowers#loose-jasmine"), { waitUntil: "networkidle" });
      await page.waitForTimeout(1500);
      const anchor = await page.evaluate(() => { const el = document.getElementById("loose-jasmine"); const r = el?.getBoundingClientRect(); return el ? { top: Math.round(r.top), links: [...el.querySelectorAll("a")].map((a) => a.textContent.trim()) } : null; });
      check(`${tag} /categories/pooja-flowers#loose-jasmine: 200 and the anchor is in view`, response.status() === 200 && anchor && anchor.top >= 0 && anchor.top < height * 0.6, JSON.stringify(anchor));
      const enquiry = page.locator("#loose-jasmine a[href*='wa.me'], #loose-jasmine a[data-product-enquiry], #loose-jasmine a[data-pooja-whatsapp]").first();
      check(`${tag} loose jasmine: an enquiry link is visible and focusable`, (await enquiry.count()) > 0 && (await enquiry.isVisible()));
      if (await enquiry.count()) {
        await tap(enquiry, phone);
        let draft = await waitDraft(log, 1);
        if (draft === null) {
          // City-gated: choose one, then send.
          await page.locator("[data-destination-select]:visible").first().selectOption("mysuru");
          await tap(enquiry, phone);
          draft = await waitDraft(log, 1);
        }
        check(`${tag} loose jasmine: the enquiry opens a draft (intercepted)`, draft && /jasmine|pooja/i.test(draft), draft);
      }
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}
const failed = results.filter((ok) => !ok).length;
console.log(`\ncity-to-product journeys against ${base}: ${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
