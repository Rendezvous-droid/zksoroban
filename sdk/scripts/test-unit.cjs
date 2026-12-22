/**
 * `npm run test:unit`: builds the SDK and runs the same suite as `npm test`.
 * With `--coverage` it runs the suite under c8, which prints a summary and
 * writes sdk/coverage/lcov.info for CI to upload.
 */
const { spawnSync } = require("node:child_process");
const path = require("node:path");

const sdkDir = path.join(__dirname, "..");

function run(command, args) {
  const { status, error } = spawnSync(command, args, { cwd: sdkDir, stdio: "inherit" });
  if (error) {
    throw error;
  }
  if (status !== 0) {
    process.exit(status ?? 1);
  }
}

if (!process.argv.includes("--coverage")) {
  run("npm", ["test"]);
  process.exit(0);
}

run("npm", ["run", "build"]);
run("npx", [
  "c8",
  "--include=src/**/*.ts",
  "--reporter=lcovonly",
  "--reporter=text-summary",
  "--reports-dir=coverage",
  "tsx",
  "--test",
  "--require",
  "./test/snapshot-setup.ts",
  "--test-force-exit",
  "test/**/*.ts"
]);
