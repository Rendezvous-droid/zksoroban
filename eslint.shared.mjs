// Shared ESLint config, used by sdk/eslint.config.mjs and demo/eslint.config.mjs.
//
// The lint tools are installed at the repo root next to TypeScript 6, because
// typescript-eslint doesn't support TypeScript 7 yet. sdk/ and demo/ have their
// own TypeScript 7, which is what type-checks and builds the code.
import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/", "coverage/", "reports/", ".stryker-tmp/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,mts,cts}"],
    rules: {
      // TypeScript already reports undefined names, and knows about globals.
      "no-undef": "off"
    }
  },
  {
    files: ["**/*.cjs"],
    languageOptions: {
      sourceType: "commonjs",
      globals: {
        __dirname: "readonly",
        console: "readonly",
        module: "writable",
        process: "readonly",
        require: "readonly"
      }
    },
    rules: { "@typescript-eslint/no-require-imports": "off" }
  },
  {
    rules: {
      "consistent-return": "error",
      "no-unused-vars": "off",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", ignoreRestSiblings: true }],
      "@typescript-eslint/no-explicit-any": "error"
    }
  },
  prettier
);
