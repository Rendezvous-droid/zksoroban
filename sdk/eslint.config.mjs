import shared from "../eslint.shared.mjs";

export default [
  ...shared,
  {
    // Library code logs through src/logger.ts. The CLI prints on purpose.
    // console.warn stays allowed for the version mismatch warning.
    files: ["src/**/*.ts"],
    ignores: ["src/cli.ts", "src/logger.ts"],
    rules: { "no-console": ["error", { allow: ["warn"] }] }
  }
];
