import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { sourceLoader } from './source-loader.mjs';

const load = sourceLoader({ mocks: { 'src/server/services/ProductPricing.ts': { withAuthoritativePrice: (product) => product } } });
const read = (file) => readFileSync(file, 'utf8');
const json = (value) => JSON.parse(JSON.stringify(value));

test('homepage hero and collection cards: the floral card collection', () => {
  const hero = read('src/components/home/HomeHero.astro');
  const heroMarkup = hero.slice(hero.indexOf('---', 3));
  assert(/Flowers for gifts, weddings and pooja\./.test(heroMarkup), 'headline');
  const shop = heroMarkup.indexOf('data-home-shop');
  const city = heroMarkup.indexOf('data-home-bengaluru');
  const image = heroMarkup.indexOf('data-home-hero-image');
  assert(shop > 0 && city > shop && image > city, 'Shop flowers, then the 2-hour link, then the photograph');
  assert(/Shop flowers/.test(heroMarkup) && heroMarkup.includes('/locations/bengaluru#two-hour-delivery') && /Eligible orders only\. Timing confirmed on WhatsApp\./.test(heroMarkup));
  assert((heroMarkup.match(/<img/g) ?? []).length === 1 && /fetchpriority="high"/.test(heroMarkup) && !/<canvas|<script/.test(heroMarkup), 'one still photograph, high priority, no script');

  const cards = read('src/components/home/HomeCollections.astro');
  const cardMarkup = cards.slice(cards.indexOf('---', 3));
  assert(!/fetchpriority/.test(cardMarkup) && (cardMarkup.match(/loading="lazy"/g) ?? []).length === 2, 'card photographs load lazily');
  assert((cardMarkup.match(/class="hc__arrow"/g) ?? []).length === 2 && /alt=""/.test(cardMarkup), 'one title and one quiet arrow per card; photographs are decorative inside the link');

  const index = read('src/pages/index.astro');
  assert(/isProductPhotograph\(product\)/.test(index) && /isListedGarland\(product\.garland\)/.test(index));
  assert(/menuOccasions\(membership, publicCatalogue\)/.test(index) && !/PetalHero|OccasionCarousel|as="image"/.test(index));
  // Each card only while its destination lists public products; photographs from published products.
  assert(/bouquetCount \? \[productCard\("\/categories\/bouquets", "Bouquets", photographed\(/.test(index));
  assert(/publicGarlands\.length \? \[\{\s*href: "\/categories\/garlands", title: "Wedding Garlands"/.test(index));
  assert(/categories\.has\("pooja-flowers"\) \? \[productCard\(POOJA_FLOWERS_LINK\.href, "Pooja Flowers"/.test(index));
  assert(/categories\.has\("car-decoration"\) \? \[productCard\(CAR_DECORATION_LINK\.href, "Car Decoration"/.test(index));
  assert(/productCard\(CORPORATE_FLORAL_GIFTING_LINK\.href, "Corporate Floral Gifting", photographed\("fragrance-festive-giftbox"\)/.test(index));
  assert(/categories\.has\("subscriptions"\) \? \[productCard\("\/categories\/subscriptions", "Flower Subscriptions"/.test(index));
  assert(/decorationPublished = publicCatalogue\.some\(\(product\) => product\.category === "Flower Decoration"\)/.test(index) && /decorationPublished \? \[\{ href: "\/categories\/events", title: "Fresh Flower Decoration" \}\]/.test(index), 'decoration only once published, one text-led card');
  assert(/slug === slug && isProductPhotograph\(product\)/.test(index), 'photographs only from public products with their own photograph');
  assert(/FIRST_OCCASIONS = \["\/occasions\/birthday", "\/occasions\/anniversary", "\/occasions\/wedding", "\/occasions\/housewarming"\]/.test(index));
});

test('homepage cards: one View bouquet action per bouquet, garland photos and codes open the design', () => {
  const bouquets = read('src/components/home/RangeBouquets.astro');
  assert(/View bouquet/.test(bouquets) && !/data-edit-add|addToCart/.test(bouquets), 'no basket button on homepage cards; the product page and header keep the basket');
  assert(/loading="lazy"/.test(bouquets) && !/fetchpriority/.test(bouquets));
  const garlands = read('src/components/home/RangeGarlands.astro');
  assert(/gl__grid/.test(garlands) && !/overflow-x: auto/.test(garlands), 'a grid, not a scrolling row');
  assert(/data-garland-code>\{design\.code\}/.test(garlands) && /loading="lazy"/.test(garlands));
  const ordering = read('src/components/home/HowOrdering.astro');
  for (const step of ['Choose a design', 'Share the city and timing', 'Confirm the quote on WhatsApp']) assert(ordering.includes(step), step);
  for (const href of ['/shipping', '/faqs', '/refunds', '/contact']) assert(ordering.includes(`href="${href}"`), href);
  const markup = ordering.slice(ordering.indexOf('---', 3));
  assert(!/testimonial|\brated\b|★/i.test(markup), 'no testimonial or rating: none is verified');
});

test('the scene renders on demand, pauses off-screen and cleans up', () => {
  const scene = read('src/scripts/petal-scene.ts');
  assert(!/from "three"/.test(scene), 'no 3D library for one scene');
  assert(/setVisible\(value\)/.test(scene) && /cancelAnimationFrame\(raf\)/.test(scene));
  assert(/if \(moving\) raf = requestAnimationFrame\(frame\);/.test(scene), 'frames only while something moves');
  assert(/webglcontextlost/.test(scene) && /deleteTexture/.test(scene) && /deleteProgram/.test(scene));
  assert(/powerPreference: "low-power"/.test(scene) && /Math\.min\(window\.devicePixelRatio \|\| 1, cap\)/.test(scene));
  assert(/reducedMotion \? 1 : 1 - Math\.exp/.test(scene), 'reduced motion: no tweening');
});

test('petal outline: closed at both ends, widest at one point; photographs stay upright and cover each petal', () => {
  const shape = load('src/shared/petalShape.ts');
  assert.equal(shape.petalHalfWidth(0), 0);
  assert(shape.petalHalfWidth(1) < 1e-9);
  const peak = Math.max(...Array.from({ length: 101 }, (_, i) => shape.petalHalfWidth(i / 100)));
  assert(Math.abs(peak - 1) < 1e-3);
  assert(/^M0\.5 1L/.test(shape.petalPath(20)) && shape.petalPath(20).endsWith('Z'));
  for (const theta of [shape.PETAL_SPREAD, 0, -shape.PETAL_SPREAD]) {
    const box = shape.petalPhotoBox(theta);
    assert(Math.abs(box.sx / box.sy - shape.PETAL_IMAGE_ASPECT) < 1e-9, 'the photograph keeps its aspect ratio');
    for (let i = 0; i <= 20; i++) {
      const v = i / 20;
      const w = shape.petalHalfWidth(v) * shape.PETAL_ASPECT / 2;
      for (const x of [-w, w]) {
        const X = Math.cos(theta) * x - Math.sin(theta) * v;
        const Y = Math.sin(theta) * x + Math.cos(theta) * v;
        assert(Math.abs(X - box.ox) <= box.sx / 2 + 1e-9 && Math.abs(Y - box.oy) <= box.sy / 2 + 1e-9, 'covered');
      }
    }
  }
});

test('quote-only ranges never show an amount; pooja products keep their own price wording; recurring plans are labelled', () => {
  for (const file of ['src/components/home/RangeBouquets.astro', 'src/components/home/RangeGarlands.astro', 'src/components/home/HomeHero.astro']) {
    assert(!/₹|formatGarlandPrice|sellingPrice/.test(read(file)), file);
  }
  assert(/QUOTE_ONLY_PRICE_LABEL/.test(read('src/components/home/RangeGarlands.astro')));
  assert(/\{product\.priceLabel\}/.test(read('src/components/home/RangeBouquets.astro')));
  const pooja = read('src/components/home/RangePooja.astro');
  assert(/\{product\.priceLabel\}/.test(pooja) && /poojaSections|sections\.map/.test(pooja));
  const guidance = load('src/data/collectionGuidance.ts');
  assert(json(guidance.POOJA_SECTIONS).some((s) => s.id === 'regular' && s.label === 'Regular deliveries'));
  // Garlands are shown by their own name and code; nothing invented about them.
  const garlands = read('src/components/home/RangeGarlands.astro');
  assert(/\{design\.code\}/.test(garlands) && /\{design\.title\}/.test(garlands) && /alt=\{design\.image\.alt\}/.test(garlands));
  assert(!/(\d+\s*(cm|inch|ft|feet|hours?|days?))|same[- ]day|rated|reviews?/i.test(garlands));
});

test('homepage metadata: national title, a real social image and truthful structured data', () => {
  const index = read('src/pages/index.astro');
  const landing = load('src/data/seoLanding.ts');
  assert.equal(landing.HOME_LANDING.title, 'Flower Delivery Across India | Bouquets & Garlands | Fresh Petals');
  assert(/title=\{HOME_LANDING\.title\}/.test(index) && /description=\{HOME_LANDING\.description\}/.test(index));
  assert(/image="\/images\/og-home\.jpg"/.test(index) && existsSync('public/images/og-home.jpg'));
  assert(/organizationNode\(Astro\.site\), websiteNode\(Astro\.site\)/.test(index) && !/Product"|AggregateRating|LocalBusiness/.test(index));
  assert(/export const prerender = true;/.test(index) && /loadOccasionMembership\(/.test(index));
  const order = ['<HomeHero', '<HomeCollections', '<RangeBouquets', 'id="home-occasion-title"', '<RangeGarlands', '<HowOrdering'].map((tag) => index.indexOf(tag));
  assert(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])), JSON.stringify(order));
});

test('phones keep search beside the basket in the homepage header, at every width', () => {
  const header = read('src/components/atelier/SiteHeader.astro');
  assert(/\.site-header--home \.site-header__actions > \.site-icon:not\(\[href="\/search"\]\)/.test(header));
  assert(/\.site-header:not\(\.site-header--home\) \.site-header__actions > a\[href="\/search"\]/.test(header), 'below 375px only other pages drop search');
});

test('petal hand-over: the first WebGL frame projects every petal exactly onto the static CSS petals', () => {
  const shape = load('src/shared/petalShape.ts');
  const scene = load('src/scripts/petal-scene.ts');
  const t = Math.tan(scene.SCENE_FOV / 2);
  // Stage sizes from the hero at 390, 768, 1366 and 1440 px; the canvas is the stage plus 8% each side and 10% above.
  for (const [sw, sh] of [[358, 250], [705, 352], [694, 478], [734, 517]]) {
    const cw = sw * 1.16, ch = sh * 1.1, ox = sw * 0.08, oy = sh * 0.1;
    const H = Math.min(0.92 * sh, 0.63 * sw); // .ph__petal --h
    const layout = { height: H, baseX: ox + sw / 2, baseY: oy + sh };
    const cam = scene.handoverCamera(layout, cw, ch);
    const d = cam.eye[2], aspect = cw / ch;
    const project = (X, Y) => [cw / 2 + ((X - cam.eye[0]) / (t * d * aspect)) * (cw / 2), ch / 2 - ((Y - cam.eye[1]) / (t * d)) * (ch / 2)];
    const turns = [shape.PETAL_SPREAD, 0, -shape.PETAL_SPREAD];
    turns.forEach((theta, i) => {
      const side = i !== 1;
      const worldScale = side ? shape.PETAL_SCALE.side : shape.PETAL_SCALE.centre;
      const worldDx = (i - 1) * shape.PETAL_OFFSET;
      const cssScale = side ? 0.83 : 1; // .ph__petal--left/right --s
      const cssDx = ((i - 1) * shape.PETAL_OFFSET) / shape.PETAL_SCALE.centre * H; // --dx × --h
      for (const [lx, ly] of [[0, 1], [0, 0], [shape.PETAL_ASPECT / 2, 0.633], [-shape.PETAL_ASPECT / 2, 0.633], [0.1, 0.9]]) {
        const rx = Math.cos(theta) * lx - Math.sin(theta) * ly, ry = Math.sin(theta) * lx + Math.cos(theta) * ly;
        const [px, py] = project(worldDx + rx * worldScale, ry * worldScale);
        const cx = layout.baseX + cssDx + rx * H * cssScale, cy = layout.baseY - ry * H * cssScale;
        assert(Math.hypot(px - cx, py - cy) < 0.75, `stage ${sw}×${sh}, petal ${i}, point (${lx}, ${ly}): WebGL ${px.toFixed(1)},${py.toFixed(1)} vs CSS ${cx.toFixed(1)},${cy.toFixed(1)}`);
      }
    });
  }
});

test('preview validation: old filter links are checked as static pages plus real browser behaviour; real redirects keep their 301s', async () => {
  const pipeline = read('scripts/cloudflare/preview-pipeline.mjs');
  assert(!/occasion=birthday', \(r\) => \(r\.status === 301/.test(pipeline), 'no server 301 expected for ?occasion=');
  assert(/filter link: static collection page/.test(pipeline) && /unexpected redirect/.test(pipeline) && /onlyfreshpetals\\\.in\\\/categories\\\/bouquets"/.test(pipeline));
  assert(!/filter-query variants \(301\)/.test(pipeline) && /filter-query variants \(static 200\)/.test(pipeline));
  assert(/check\('legacy \/studio', '\/studio', \(r\) => \(r\.status === 301/.test(pipeline) && /check\('trailing slash', '\/faqs\/'/.test(pipeline));
  assert(/runBrowserChecks\(base/.test(pipeline));
  // A missing browser is a failure, never a silent pass.
  const { runBrowserChecks } = await import('../cloudflare/preview-browser.mjs');
  const results = await runBrowserChecks('http://127.0.0.1:9', { playwright: '/nonexistent/playwright-core.mjs' });
  assert.equal(results.length, 1);
  assert.equal(results[0].ok, false);
  assert.match(results[0].evidence, /NOT executed/);
  // The preview job installs the browser driver; the production job does not run browser checks.
  const workflow = read('.github/workflows/cloudflare.yml');
  const preview = workflow.slice(workflow.indexOf('\n  preview:'), workflow.indexOf('\n  production:'));
  const production = workflow.slice(workflow.indexOf('\n  production:'));
  assert(/npm install --no-save --no-package-lock playwright-core@/.test(preview) && !/playwright/.test(production));
});
