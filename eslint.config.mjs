import { defineConfig, globalIgnores } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

const webFiles = ["apps/web/**/*.{js,jsx,mjs,ts,tsx,mts,cts}"];
const scopedNextConfig = nextCoreWebVitals.map((config) =>
  config.ignores ? config : { ...config, files: webFiles },
);

export default defineConfig([
  ...scopedNextConfig,
  ...nextTypeScript,
  {
    files: webFiles,
    settings: {
      next: {
        rootDir: "apps/web/",
      },
    },
    rules: {
      "@next/next/no-html-link-for-pages": "off",
    },
  },
  globalIgnores([
    "**/.next*/**",
    "**/.build-temp/**",
    "**/.open-next/**",
    "**/.turbo/**",
    "**/.wrangler/**",
    "**/dist/**",
    "**/node_modules/**",
    "apps/web/next-env.d.ts",
  ]),
]);
