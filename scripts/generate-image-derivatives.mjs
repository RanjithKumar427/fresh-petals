// Discovery Architecture Hardening (Phase 5), Workstream C milestone —
// generates src/data/imageVariants.json, a static lookup of resized
// derivative files for every product image, additively -- it never
// overwrites or moves an original. Same traversal pattern as
// scripts/generate-image-dimensions.mjs (Phase 3): parse
// productCatalog.ts for every `image: "..."` string, resolve it under
// public/, read it with `sharp` (already a direct dependency, confirmed
// in package.json before writing this script -- not a new one).
//
// Why these three widths: the Phase 4 audit measured real rendered
// column widths across every breakpoint the discovery grid uses --
// roughly 156-195px at the narrowest mobile tier, 235-367px across
// tablet, 228-248px on desktop (capped by the grid's max-w-7xl). 240 /
// 480 / 720 covers that whole range at both 1x and 2x density without
// generating "dozens of unnecessary variants" -- three sizes, not a
// full responsive-image ladder.
//
// Every derivative is written as .webp regardless of the source format
// (a few originals are .jpg) purely for smaller output size; the
// original file and its own <img src> fallback are completely untouched
// -- DiscoveryPostCard.astro only ADDS a srcset/sizes pair pointing at
// these when they exist, and falls back to plain <img src> exactly as
// before when they don't.
//
// Run manually whenever product photography changes:
//
//   node scripts/generate-image-derivatives.mjs
//
// The manifest is shared (home and hero scripts add their own entries), so
// this script merges into it: entries it does not produce are kept when every
// file they name exists, and entries naming a missing file are dropped. A
// width is generated only when the original is wider than it (no
// enlargement), so each srcset descriptor is the file's real width; the
// original itself is the largest candidate (src/data/photoManifest.ts). An
// existing derivative of the right width is kept as it is; a derivative named
// for a width the original does not reach is deleted. SVGs need none.

import { readFileSync, writeFileSync, existsSync, mkdirSync, unlinkSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import sharp from "sharp";

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const catalogPath = path.join(rootDir, "src/data/productCatalog.ts");
const outputPath = path.join(rootDir, "src/data/imageVariants.json");
const publicDir = path.join(rootDir, "public");

const DERIVATIVE_WIDTHS = [240, 480, 720];
const onDisk = (publicPath) => path.join(publicDir, publicPath.replace(/^\//, ""));

const catalogSource = readFileSync(catalogPath, "utf8");
const imagePaths = new Set();
const imageRe = /image: "([^"]+)"/g;
let match;
while ((match = imageRe.exec(catalogSource))) {
  imagePaths.add(match[1]);
}

const previous = existsSync(outputPath) ? JSON.parse(readFileSync(outputPath, "utf8")) : {};
const variants = {};
const missing = [];
const failed = [];
const removed = [];
const deleted = [];

for (const imagePath of imagePaths) {
  if (/\.svg$/i.test(imagePath)) continue;
  const absoluteSourcePath = onDisk(imagePath);

  if (!existsSync(absoluteSourcePath)) {
    missing.push(imagePath);
    continue;
  }

  const { width: sourceWidth } = await sharp(absoluteSourcePath).metadata();
  const parsed = path.parse(imagePath);
  const entry = {};

  for (const width of DERIVATIVE_WIDTHS) {
    const derivativeRelativePath = path.posix.join(
      parsed.dir.replaceAll("\\", "/"),
      `${parsed.name}-${width}w.webp`
    );
    const derivativeAbsolutePath = onDisk(derivativeRelativePath);

    // Wider than the original: no derivative (an enlarged copy, or a smaller file named for this width, would carry a false descriptor).
    if (!sourceWidth || width > sourceWidth) {
      if (existsSync(derivativeAbsolutePath)) {
        unlinkSync(derivativeAbsolutePath);
        deleted.push(derivativeRelativePath);
      }
      continue;
    }

    try {
      const current = existsSync(derivativeAbsolutePath) ? await sharp(derivativeAbsolutePath).metadata() : null;
      if (current?.width !== width) {
        mkdirSync(path.dirname(derivativeAbsolutePath), { recursive: true });
        await sharp(absoluteSourcePath)
          .resize({ width })
          .webp({ quality: 82 })
          .toFile(derivativeAbsolutePath);
      }
      entry[width] = derivativeRelativePath;
    } catch (error) {
      failed.push({ imagePath, width, error: String(error) });
    }
  }

  if (Object.keys(entry).length > 0) {
    variants[imagePath] = entry;
  }
}

// Entries from other scripts: kept while the original and every derivative exist.
for (const [imagePath, entry] of Object.entries(previous)) {
  if (imagePaths.has(imagePath)) continue;
  if (existsSync(onDisk(imagePath)) && Object.values(entry).every((file) => existsSync(onDisk(file)))) variants[imagePath] = entry;
  else removed.push(imagePath);
}

const ordered = Object.fromEntries(
  [...Object.keys(previous).filter((key) => key in variants), ...Object.keys(variants).filter((key) => !(key in previous))].map((key) => [key, variants[key]])
);
writeFileSync(outputPath, JSON.stringify(ordered, null, 2) + "\n");

console.log(
  `Wrote derivatives for ${Object.keys(ordered).length} image(s) (up to ${DERIVATIVE_WIDTHS.join("/")}w, never wider than the original) to ${outputPath}`
);

if (removed.length > 0) {
  console.log(`\nRemoved ${removed.length} manifest entr${removed.length === 1 ? "y" : "ies"} naming missing files:`);
  removed.forEach((p) => console.log(`  ${p}`));
}

if (deleted.length > 0) {
  console.log(`\nDeleted ${deleted.length} derivative(s) named for a width the original does not reach:`);
  deleted.forEach((p) => console.log(`  ${p}`));
}

if (missing.length > 0) {
  console.log(`\nWARNING -- ${missing.length} referenced image(s) could not be read:`);
  missing.forEach((p) => console.log(`  ${p}`));
}

if (failed.length > 0) {
  console.log(`\nWARNING -- ${failed.length} derivative(s) failed to generate:`);
  failed.forEach(({ imagePath, width, error }) => console.log(`  ${imagePath} @ ${width}w: ${error}`));
}
