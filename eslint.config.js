import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  globalIgnores([
    "**/dist",
    "**/node_modules",
    "**/src-tauri/target",
    "**/src-tauri/gen",
    "spikes",
  ]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
  },
  {
    // Config files run in Node.
    files: ["*.{js,ts}", "**/vite.config.ts", "**/vitest.config.ts"],
    languageOptions: { globals: globals.node },
  },
  {
    // shadcn/ui components export variant helpers next to components.
    files: ["**/components/ui/**"],
    rules: { "react-refresh/only-export-components": "off" },
  },
]);
