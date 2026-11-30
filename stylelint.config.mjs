/** @type {import("stylelint").Config} */
const config = {
  extends: ["stylelint-config-standard"],
  rules: {
    // CSS Modules class names are camelCase so they read naturally in TSX
    "selector-class-pattern": [
      "^[a-z][a-zA-Z0-9]*$",
      { message: "Expected class name to be camelCase" },
    ],
    // Components use semantic tokens, never raw colours (ADR 0007).
    // Raw values are only allowed in the tokens file (see overrides).
    "color-no-hex": true,
    "color-named": "never",
  },
  overrides: [
    {
      files: ["src/styles/tokens.css"],
      rules: { "color-no-hex": null, "color-named": null },
    },
  ],
};

export default config;
