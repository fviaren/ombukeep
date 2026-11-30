import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "coverage/**",
      "playwright-report/**",
      "test-results/**",
      "next-env.d.ts",
    ],
  },
  {
    rules: {
      // AGENTS.md: const arrow functions, named exports, no any
      "func-style": ["error", "expression"],
      "import/no-default-export": "error",
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
  {
    // Files that Next.js and tooling load through their default export
    files: [
      "src/app/**/{page,layout,not-found,error,global-error,loading,template,default,route,opengraph-image,icon}.tsx",
      "*.config.{ts,mts,mjs,js}",
    ],
    rules: {
      "import/no-default-export": "off",
    },
  },
];

export default eslintConfig;
