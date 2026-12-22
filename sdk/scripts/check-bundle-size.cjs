/**
 * Prints the gzipped size of the browser bundle and exits non-zero if it is
 * over budget. Runs at the end of `npm run build:browser`. The budget lives in
 * sdk/package.json under "browserBundle.maxGzipKB" (1 KB = 1000 bytes, the
 * same unit Vite reports).
 */
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const { browserBundle } = require("../package.json");

const budgetKB = browserBundle?.maxGzipKB;
if (typeof budgetKB !== "number" || !(budgetKB > 0)) {
  console.error('sdk/package.json needs a positive "browserBundle.maxGzipKB"');
  process.exit(1);
}

const outDir = path.join(__dirname, "..", "dist", "browser");
if (!fs.existsSync(outDir)) {
  console.error(`${outDir} not found, run "npm run build:browser" first`);
  process.exit(1);
}

// The build is configured to emit one file, but count every emitted module so
// a future code split can't move weight out of sight.
const files = fs
  .readdirSync(outDir, { recursive: true })
  .filter((file) => /\.(mjs|js|wasm)$/.test(file));
if (files.length === 0) {
  console.error(`No bundle files found in ${outDir}`);
  process.exit(1);
}

const gzipBytes = files.reduce(
  (total, file) => total + zlib.gzipSync(fs.readFileSync(path.join(outDir, file))).length,
  0
);
const sizeKB = (gzipBytes / 1000).toFixed(2);

if (gzipBytes > budgetKB * 1000) {
  console.error(`Bundle size ${sizeKB} KB exceeds budget of ${budgetKB} KB`);
  process.exit(1);
}

console.log(`Browser bundle size: ${sizeKB} KB gzipped (budget ${budgetKB} KB)`);
