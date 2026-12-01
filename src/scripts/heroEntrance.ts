// Homepage entrance (slide 1 only, once per tab session): the bouquet seen
// through a light warm haze, a petal field already in the air, then a soft
// diagonal breeze that clears the haze while the same petals keep moving, and
// a taper into the still hero by about 4.5 s. One continuous shot.
//
// Depth, on three planes (as on katiasmet.com: size, focus and speed together):
//   far   small, pale and slow; behind the bouquet, so they disappear behind it
//   mid   sharp, fluttering, turning edge-on; some behind the bouquet, some in
//         front of it
//   near  a few large, soft (out-of-focus) petals crossing the frame edges fast
// The bouquet occludes the far and the "behind" petals through a cutout made
// in the browser from the hero photograph itself and a small silhouette mask
// (public/images/hero/hero-bouquets-mask-836w.webp, in photograph coordinates),
// both mapped through the image's own object-fit: cover / object-position, so
// it stays aligned with every responsive crop.
//
// Renderer: one 2D canvas behind the text scrim, the copy and the controls
// (no pointer events, outside layout and the accessibility tree). It draws
// only while playing; ending fades the canvas out and frees it.
// This module is loaded only when the scene is going to play.

export type SceneEnd = "done" | "slide" | "scroll" | "hidden" | "landing" | "resize" | "error";

export interface SceneSetup {
  slide: HTMLElement;
  image: HTMLImageElement;
  host: HTMLElement;
  canvas: HTMLCanvasElement;
  /** Above the scrim, under the copy: the in-front plane. */
  frontHost: HTMLElement;
  frontCanvas: HTMLCanvasElement;
  /** Copy and controls, in slide coordinates: petals start clear of them. */
  avoid: DOMRect[];
  maskSrc: string;
  petalSrcs: { blush: string; cream: string };
  /** First frame drawn: playback has begun. */
  onBegin: () => void;
  onEnd: (reason: SceneEnd) => void;
}

export interface Scene {
  start(): void;
  end(reason: SceneEnd): void;
  /** Counts of petals seen passing behind / in front of the bouquet (diagnostics). */
  stats(): { behind: number; front: number; petals: number };
}

const DURATION = 4.5;
const HAZE = [250, 238, 228] as const; // warm ivory-blush, from the photograph's light
export const HAZE_ALPHA = 0.42; // matches the first-paint haze in HomeCarousel.astro

type Plane = "far" | "mid" | "near";
type Petal = {
  plane: Plane;
  front: boolean;
  x: number;
  y: number;
  size: number;
  alpha: number;
  sprite: number;
  rot: number;
  rotV: number;
  flip: number;
  flipV: number;
  sway: number;
  swayF: number;
  swayA: number;
  fall: number;
  gain: number;
  // occlusion bookkeeping
  inside: number;
  seen: boolean;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// Seeded, so a layout always gets the same field (and tests are repeatable).
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function load(src: string, ms: number): Promise<HTMLImageElement | null> {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  return Promise.race([
    img.decode().then(() => img, () => null),
    new Promise<null>((resolve) => window.setTimeout(() => resolve(null), ms)),
  ]);
}

function canvasOf(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

// Breeze strength (0–1): a light drift on arrival, rising through the reveal,
// tapering to stillness by the end.
function breeze(t: number) {
  return 0.18 + 0.82 * smooth(0.35, 1.2, t) - 0.95 * smooth(2.1, 4.2, t);
}

export async function prepareScene(setup: SceneSetup): Promise<Scene | null> {
  const { slide, image, host, canvas, frontHost, frontCanvas } = setup;
  const box = slide.getBoundingClientRect();
  const W = box.width;
  const H = box.height;
  if (!W || !H || !image.naturalWidth) return null;
  const phone = W < 760;

  const [mask, blush, cream] = await Promise.all([load(setup.maskSrc, 900), load(setup.petalSrcs.blush, 900), load(setup.petalSrcs.cream, 900)]);
  if (!mask || !blush || !cream) return null;

  const dpr = Math.min(window.devicePixelRatio || 1, phone ? 2 : 1.5);
  const back = canvas.getContext("2d", { alpha: true });
  const fore = frontCanvas.getContext("2d", { alpha: true });
  if (!back || !fore) return null;
  let ctx = back;
  for (const c of [canvas, frontCanvas]) {
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
  }

  // The photograph's cover mapping (object-fit: cover, computed object-position).
  const ir = image.getBoundingClientRect();
  const nw = image.naturalWidth;
  const nh = image.naturalHeight;
  const k = Math.max(ir.width / nw, ir.height / nh);
  const [px, py] = getComputedStyle(image).objectPosition.split(" ").map((p) => (/%$/.test(p) ? parseFloat(p) / 100 : 0.5));
  const dw = nw * k;
  const dh = nh * k;
  const ox = ir.left - box.left + (ir.width - dw) * (Number.isFinite(px) ? px : 0.5);
  const oy = ir.top - box.top + (ir.height - dh) * (Number.isFinite(py) ? py : 0.5);

  // Bouquet cutout at device resolution: the mask, then the photograph inside it.
  const cut = canvasOf(W * dpr, H * dpr);
  const cc = cut.getContext("2d")!;
  cc.setTransform(dpr, 0, 0, dpr, 0, 0);
  cc.drawImage(mask, ox, oy, dw, dh);
  cc.globalCompositeOperation = "source-in";
  cc.drawImage(image, ox, oy, dw, dh);

  // Silhouette lookup in slide coordinates (for choosing and counting passes).
  const mw = mask.naturalWidth;
  const mh = mask.naturalHeight;
  const mc = canvasOf(mw, mh);
  const mctx = mc.getContext("2d", { willReadFrequently: true })!;
  mctx.drawImage(mask, 0, 0);
  const alphaData = mctx.getImageData(0, 0, mw, mh).data;
  const inBouquet = (x: number, y: number) => {
    const u = Math.floor(((x - ox) / dw) * mw);
    const v = Math.floor(((y - oy) / dh) * mh);
    if (u < 0 || v < 0 || u >= mw || v >= mh) return false;
    return alphaData[(v * mw + u) * 4 + 3] > 140;
  };

  // Petal sprites: blush, cream and a deeper rose (Fresh Petals' palette),
  // each pre-rendered per plane: far (paler, slightly soft), mid (sharp),
  // near (large and out of focus).
  const filterOk = typeof (ctx as CanvasRenderingContext2D & { filter?: string }).filter === "string";
  const sprites: HTMLCanvasElement[] = [];
  const spriteIndex: Record<Plane, number[]> = { far: [], mid: [], near: [] };
  // Deeper than the bouquet's own pinks, so the petals separate from it.
  const art: [HTMLImageElement, string | null][] = [[blush, "rgba(214, 112, 132, 0.34)"], [cream, null], [blush, "rgba(186, 74, 98, 0.5)"]];
  const planeSpec: Record<Plane, { px: number; blur: number; pale: number }> = {
    far: { px: 48, blur: 0.5, pale: 0.08 },
    mid: { px: 104, blur: 0, pale: 0 },
    near: { px: 180, blur: 3.5, pale: 0 },
  };
  for (const plane of ["far", "mid", "near"] as Plane[]) {
    const spec = planeSpec[plane];
    for (const [src, tint] of art) {
      const pad = Math.max(spec.blur * 3, plane === "mid" ? 10 : 0);
      const w = spec.px + pad * 2;
      const h = spec.px * 1.12 + pad * 2;
      const c = canvasOf(w, h);
      const s = c.getContext("2d")!;
      const base = canvasOf(spec.px, spec.px * 1.12);
      const b = base.getContext("2d")!;
      b.drawImage(src, 0, 0, base.width, base.height);
      if (tint) {
        b.globalCompositeOperation = "source-atop";
        b.fillStyle = tint;
        b.fillRect(0, 0, base.width, base.height);
      }
      if (spec.pale) {
        b.globalCompositeOperation = "source-atop";
        b.fillStyle = `rgba(${HAZE[0]}, ${HAZE[1]}, ${HAZE[2]}, ${spec.pale})`;
        b.fillRect(0, 0, base.width, base.height);
      }
      if (spec.blur && filterOk) s.filter = `blur(${spec.blur}px)`;
      if (plane === "mid") {
        // A soft contact shadow so a sharp petal reads over the flowers.
        s.save();
        s.globalAlpha = 0.28;
        s.filter = filterOk ? "blur(3px) brightness(0.2)" : "none";
        s.drawImage(base, pad + 2, pad + 4);
        s.restore();
      }
      s.drawImage(base, pad, pad);
      if (spec.blur && !filterOk) {
        // Without canvas filters: a soft-focus approximation (down- and up-scale).
        const tiny = canvasOf(w / 4, h / 4);
        tiny.getContext("2d")!.drawImage(c, 0, 0, tiny.width, tiny.height);
        s.clearRect(0, 0, w, h);
        s.imageSmoothingQuality = "high";
        s.drawImage(tiny, 0, 0, w, h);
      }
      spriteIndex[plane].push(sprites.length);
      sprites.push(c);
    }
  }

  // The field. Petals start already in the air across the artwork (clear of
  // the copy and controls), and are chosen by simulating each candidate's
  // path through the breeze so that some mid petals clearly pass behind the
  // bouquet and others in front of it.
  const random = rng(Math.round(W) * 31 + Math.round(H));
  const avoid = setup.avoid.map((r) => ({ l: r.left - 16, r: r.right + 16, t: r.top - 12, b: r.bottom + 12 }));
  const clearOfCopy = (x: number, y: number, pad: number) => !avoid.some((a) => x > a.l - pad && x < a.r + pad && y > a.t - pad && y < a.b + pad);
  const unit = phone ? Math.max(W, 360) * 0.9 : W;
  // Wind direction: on wide screens a diagonal breeze from the upper left
  // (the open wall above the headline) down across the bouquet, away from the
  // copy; on phones a flatter one from the lower left, under the copy.
  const dir = phone ? { x: 0.96, y: -0.16 } : { x: 0.93, y: 0.36 };
  // The haze clears from the corner the breeze comes from.
  const corner = { x: dir.x >= 0 ? 0 : W, y: dir.y >= 0 ? 0 : H };
  const windPeak = unit * (phone ? 0.16 : 0.1);
  const spec: Record<Plane, { fall: number; gain: number; size: [number, number]; alpha: [number, number] }> = phone
    ? {
        far: { fall: 9, gain: 0.3, size: [6, 10], alpha: [0.7, 0.9] },
        mid: { fall: 24, gain: 0.9, size: [20, 30], alpha: [1, 1] },
        near: { fall: 40, gain: 1.6, size: [50, 70], alpha: [0.7, 0.82] },
      }
    : {
        far: { fall: 11, gain: 0.3, size: [9, 15], alpha: [0.7, 0.9] },
        mid: { fall: 30, gain: 0.9, size: [28, 40], alpha: [1, 1] },
        near: { fall: 52, gain: 1.15, size: [88, 120], alpha: [0.78, 0.88] },
      };
  const counts = phone ? { far: 16, behind: 6, front: 7, near: 3 } : { far: 34, behind: 10, front: 10, near: 5 };

  const make = (plane: Plane, front: boolean, x: number, y: number): Petal => {
    const s = spec[plane];
    return {
      plane,
      front,
      x,
      y,
      size: s.size[0] + random() * (s.size[1] - s.size[0]),
      alpha: s.alpha[0] + random() * (s.alpha[1] - s.alpha[0]),
      sprite: spriteIndex[plane][Math.floor(random() * 3)],
      rot: random() * Math.PI * 2,
      rotV: (random() - 0.5) * (plane === "near" ? 1.2 : 2.4),
      flip: random() * Math.PI * 2,
      flipV: plane === "mid" ? 2.2 + random() * 2.6 : plane === "far" ? 0.8 + random() : 0.5 + random() * 0.6,
      sway: random() * Math.PI * 2,
      swayF: 1.1 + random() * 1.4,
      swayA: (plane === "far" ? 4 : plane === "mid" ? 14 : 22) * (phone ? 0.7 : 1),
      fall: s.fall * (0.8 + random() * 0.4),
      gain: s.gain * (0.85 + random() * 0.3),
      inside: 0,
      seen: false,
    };
  };

  const step = (p: Petal, t: number, dt: number) => {
    const b = breeze(t) * windPeak * p.gain;
    p.sway += p.swayF * dt;
    p.x += (dir.x * b + Math.cos(p.sway) * p.swayA * 0.6) * dt;
    p.y += (p.fall * (0.45 + 0.55 * (1 - smooth(3.2, 4.5, t))) + dir.y * b + Math.sin(p.sway * 1.3) * p.swayA * 0.25) * dt;
    p.rot += p.rotV * dt * (0.5 + breeze(t));
    p.flip += p.flipV * dt * (0.6 + breeze(t));
  };

  // Simulate a candidate (a copy) over the reveal and classify its path.
  const simulate = (p: Petal) => {
    const q = { ...p };
    let inside = 0;
    let outsideThenIn = false;
    let wasOut = false;
    let onScreen = 0;
    for (let t = 0; t < 3.2; t += 1 / 30) {
      step(q, t, 1 / 30);
      const vis = q.x > 0 && q.x < W && q.y > 0 && q.y < H;
      if (!vis) continue;
      onScreen += 1;
      const ib = inBouquet(q.x, q.y);
      if (t > 0.35 && t < 2.8) {
        if (!ib) wasOut = true;
        if (ib) {
          inside += 1;
          if (wasOut) outsideThenIn = true;
        }
      }
    }
    return { inside, outsideThenIn, onScreen };
  };

  const petals: Petal[] = [];
  const startArea = (plane: Plane, front = true) => {
    // Desktop: "behind" petals start on the open wall above and beside the
    // headline, upwind of the bouquet; the others across the photograph right
    // of the copy. Phones: below the copy, across the width.
    if (!phone && plane === "mid" && !front) return { x: W * 0.3 + random() * W * 0.24, y: H * 0.01 + random() * H * 0.2 };
    // Near petals: along the frame edges (the top and right edges on wide
    // screens, the sides on phones), so they cross the corners of the shot.
    // Phones: some front petals over the roses beside the headline's lines.
    if (phone && plane === "mid" && front && random() < 0.45) return { x: W * (0.62 + random() * 0.33), y: H * (0.04 + random() * 0.4) };
    if (plane === "near") {
      const side = random();
      if (phone) return side < 0.5 ? { x: -W * 0.05 + random() * W * 0.1, y: H * (0.55 + random() * 0.3) } : { x: W * (0.85 + random() * 0.12), y: H * (0.35 + random() * 0.4) };
      return side < 0.35 ? { x: W * (0.84 + random() * 0.1), y: -H * 0.06 + random() * H * 0.1 } : { x: W * (0.88 + random() * 0.1), y: H * (0.08 + random() * 0.62) };
    }
    const copyRight = phone ? 0 : Math.max(...avoid.filter((a) => a.b < H * 0.8).map((a) => a.r), W * 0.34);
    // Phones: anywhere clear of the copy (the open area beside the headline's
    // lines, over the roses, and the band under the copy); far petals also
    // drift behind the scrim.
    const copyBottom = phone ? H * 0.03 : 0;
    const x0 = phone ? -W * 0.1 : plane === "near" ? copyRight - 80 : plane === "far" ? W * 0.28 : copyRight;
    const x1 = phone ? W * 0.95 : W * 0.98;
    const y0 = phone ? copyBottom - (plane === "far" ? 40 : 0) : H * 0.04;
    const y1 = H * (phone ? 0.86 : 0.86);
    return { x: x0 + random() * (x1 - x0), y: y0 + random() * (y1 - y0) };
  };
  const pick = (plane: Plane, front: boolean, n: number, want: (r: ReturnType<typeof simulate>) => boolean) => {
    let tries = 0;
    let added = 0;
    while (added < n && tries < 400) {
      tries += 1;
      const a = startArea(plane, front);
      if (plane !== "far" && !clearOfCopy(a.x, a.y, plane === "near" ? 30 : 10)) continue;
      // Already in the air: not starting inside the bouquet for "behind"
      // petals (they enter behind it during the reveal).
      if (plane === "mid" && !front && inBouquet(a.x, a.y)) continue;
      const p = make(plane, front, a.x, a.y);
      if (!want(simulate(p)) && tries < 300) continue;
      petals.push(p);
      added += 1;
    }
  };
  pick("far", false, counts.far, (r) => r.onScreen > 20);
  pick("mid", false, counts.behind, (r) => r.outsideThenIn && r.inside > 8);
  pick("mid", true, counts.front, (r) => r.inside > 10);
  pick("near", true, counts.near, (r) => r.onScreen > 12);
  // Haze puffs: a few slow, soft patches so the haze has body, carried by the
  // same breeze, thinning as the clearing front passes them.
  const puffs = Array.from({ length: phone ? 3 : 5 }, () => ({
    x: W * (0.25 + random() * 0.8),
    y: H * (0.15 + random() * 0.75),
    r: Math.max(W, H) * (0.22 + random() * 0.2),
    a: 0.12 + random() * 0.08,
  }));

  // The clearing front: projection along the breeze direction, 0 at the lower
  // left corner and 1 at the upper right.
  const proj = (x: number, y: number) => {
    const ax = corner.x;
    const ay = corner.y;
    return ((x - ax) * dir.x + (y - ay) * dir.y) / (Math.abs(W * dir.x) + Math.abs(H * dir.y));
  };
  const reach = Math.abs(W * dir.x) + Math.abs(H * dir.y);
  const front = (t: number) => -0.35 + 1.75 * smooth(0.4, 2.2, t);

  let raf = 0;
  let t0 = 0;
  let last = 0;
  let ended = false;
  let begun = false;
  const stats = { behind: 0, front: 0 };

  const drawPetal = (p: Petal, fade: number) => {
    const sprite = sprites[p.sprite];
    const sx = Math.cos(p.flip);
    const edge = Math.max(Math.abs(sx), 0.07) * Math.sign(sx || 1);
    const w = p.size * (sprite.width / planeSpec[p.plane].px);
    const h = w * (sprite.height / sprite.width);
    ctx.save();
    ctx.globalAlpha = p.alpha * fade * (0.82 + 0.18 * Math.abs(sx));
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.scale(edge, 1);
    ctx.drawImage(sprite, -w / 2, -h / 2, w, h);
    ctx.restore();
  };

  const frame = (now: number) => {
    if (ended) return;
    const t = (now - t0) / 1000;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (t >= DURATION) return finish("done");
    ctx = back;
    fore.setTransform(dpr, 0, 0, dpr, 0, 0);
    fore.clearRect(0, 0, W, H);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const fade = 1 - smooth(3.5, DURATION, t);
    for (const p of petals) step(p, t, dt);

    // Behind the bouquet: far petals and the "behind" mid petals.
    for (const p of petals) if (p.plane === "far" || (p.plane === "mid" && !p.front)) drawPetal(p, fade);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(cut, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // The haze: uniform at first, cleared by a soft diagonal front.
    const f = front(t);
    const band = 0.3;
    const g = ctx.createLinearGradient(corner.x, corner.y, corner.x + dir.x * reach, corner.y + dir.y * reach);
    const stops: [number, number][] = [
      [0, smooth(f - band, f + band, 0)],
      [clamp(f - band, 0, 1), smooth(f - band, f + band, clamp(f - band, 0, 1))],
      [clamp(f, 0, 1), smooth(f - band, f + band, clamp(f, 0, 1))],
      [clamp(f + band, 0, 1), smooth(f - band, f + band, clamp(f + band, 0, 1))],
      [1, smooth(f - band, f + band, 1)],
    ];
    for (const [o, a] of stops) g.addColorStop(o, `rgba(${HAZE[0]}, ${HAZE[1]}, ${HAZE[2]}, ${(HAZE_ALPHA * a).toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const drift = breeze(t) * windPeak * 0.35;
    for (const puff of puffs) {
      puff.x += dir.x * drift * dt;
      puff.y += dir.y * drift * dt;
      const left = smooth(f - band, f + band, proj(puff.x, puff.y)) * smooth(0, 0.35, t);
      if (left < 0.01) continue;
      const rg = ctx.createRadialGradient(puff.x, puff.y, 0, puff.x, puff.y, puff.r);
      rg.addColorStop(0, `rgba(${HAZE[0]}, ${HAZE[1]}, ${HAZE[2]}, ${(puff.a * left).toFixed(3)})`);
      rg.addColorStop(1, `rgba(${HAZE[0]}, ${HAZE[1]}, ${HAZE[2]}, 0)`);
      ctx.fillStyle = rg;
      ctx.fillRect(puff.x - puff.r, puff.y - puff.r, puff.r * 2, puff.r * 2);
    }

    // In front: the "front" mid petals, then the near plane (front canvas).
    ctx = fore;
    for (const p of petals) if (p.plane === "mid" && p.front) drawPetal(p, fade);
    for (const p of petals) if (p.plane === "near") drawPetal(p, fade);

    // Diagnostics: a mid petal hidden behind the bouquet (or drawn over it)
    // for at least ~150 ms while on screen counts as one pass.
    for (const p of petals) {
      if (p.plane !== "mid" || p.seen) continue;
      const on = p.x > 0 && p.x < W && p.y > 0 && p.y < H && inBouquet(p.x, p.y);
      p.inside = on ? p.inside + dt : 0;
      if (p.inside > 0.15) {
        p.seen = true;
        if (p.front) stats.front += 1;
        else stats.behind += 1;
      }
    }

    if (!begun) {
      begun = true;
      setup.onBegin();
    }
    raf = requestAnimationFrame(frame);
  };

  const release = () => {
    cancelAnimationFrame(raf);
    for (const c of [canvas, frontCanvas]) {
      c.width = 1;
      c.height = 1;
    }
    frontHost.hidden = true;
    frontHost.classList.remove("is-ending");
    cut.width = 1;
    cut.height = 1;
    host.hidden = true;
    host.classList.remove("is-ending");
  };
  const finish = (reason: SceneEnd) => {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(raf);
    host.dataset.behind = String(stats.behind);
    host.dataset.front = String(stats.front);
    host.dataset.ended = reason;
    if (reason === "done") release();
    else {
      // Interrupted: a short fade, then gone.
      host.classList.add("is-ending");
      frontHost.classList.add("is-ending");
      window.setTimeout(release, 260);
    }
    setup.onEnd(reason);
  };

  return {
    start() {
      host.hidden = false;
      frontHost.hidden = false;
      t0 = last = performance.now();
      raf = requestAnimationFrame((now) => {
        t0 = last = now;
        frame(now);
      });
    },
    end: finish,
    stats: () => ({ ...stats, petals: petals.length }),
  };
}
