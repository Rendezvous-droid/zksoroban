// `npm run format` in sdk/ and demo/. Rewrites files by default;
// `npm run format -- --check` only reports, which is what CI uses.
import { spawnSync } from "node:child_process";

const mode = process.argv.includes("--check") ? "--check" : "--write";
const { status, error } = spawnSync(
  "npx",
  ["prettier", mode, "--ignore-path", "../.gitignore", "**/*.{ts,mts,cts,js,mjs,cjs}"],
  { stdio: "inherit" }
);
if (error) {
  throw error;
}
process.exit(status ?? 1);
