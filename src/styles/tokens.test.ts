import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Guards ADR 0007: every colour pairing in every theme meets WCAG AA, in
// light and dark mode. New themes are picked up automatically.

type Mode = "light" | "dark";

const tokensCss = readFileSync(fileURLToPath(new URL("./tokens.css", import.meta.url)), "utf8");

const themeBlocks = [...tokensCss.matchAll(/\[data-theme="([a-z]+)"\]\s*\{([^}]*)\}/g)].map(
  ([, name = "", body = ""]) => ({ name, body }),
);

const readDeclarations = (body: string) =>
  new Map(
    [...body.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map(([, n = "", v = ""]) => [n, v.trim()]),
  );

const resolveColour = (value: string, declarations: Map<string, string>, mode: Mode): string => {
  const lightDark = /^light-dark\((.+),\s*(.+)\)$/.exec(value);
  if (lightDark) {
    const [, light = "", dark = ""] = lightDark;
    return resolveColour(mode === "light" ? light : dark, declarations, mode);
  }
  const variable = /^var\((--[a-z0-9-]+)\)$/.exec(value);
  if (variable) {
    const referenced = declarations.get(variable[1] ?? "");
    if (!referenced) throw new Error(`Unknown token ${variable[1]}`);
    return resolveColour(referenced, declarations, mode);
  }
  if (value === "#fff") return "#ffffff";
  if (value === "#000") return "#000000";
  if (/^#[0-9a-f]{6}$/.test(value)) return value;
  throw new Error(`Can't resolve colour "${value}"`);
};

const relativeLuminance = (hex: string) => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrastRatio = (a: string, b: string) => {
  const [lighter, darker] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05);
};

// Text needs 4.5:1; borders of form fields and focus rings need 3:1
const pairings = [
  ["--color-text", "--color-surface", 4.5],
  ["--color-text", "--color-surface-raised", 4.5],
  ["--color-text", "--color-surface-sunken", 4.5],
  ["--color-text-muted", "--color-surface", 4.5],
  ["--color-text-muted", "--color-surface-raised", 4.5],
  ["--color-text-muted", "--color-surface-sunken", 4.5],
  ["--color-accent", "--color-surface", 4.5],
  ["--color-accent", "--color-surface-raised", 4.5],
  ["--color-on-accent", "--color-accent", 4.5],
  ["--color-danger", "--color-surface", 4.5],
  ["--color-danger", "--color-surface-raised", 4.5],
  ["--color-on-danger", "--color-danger", 4.5],
  ["--color-border-strong", "--color-surface", 3],
  ["--color-border-strong", "--color-surface-raised", 3],
  ["--color-focus", "--color-surface", 3],
  ["--color-viewer-text", "--color-viewer-surface", 4.5],
  ["--color-viewer-text-muted", "--color-viewer-surface", 4.5],
  ["--color-accent", "--color-accent-tint", 4.5],
  ["--color-accent", "--color-accent-tint-hover", 4.5],
  ["--color-on-sheet", "--color-sheet", 4.5],
  ["--color-on-photo-frame", "--color-photo-frame", 4.5],
  ["--color-text", "--color-card", 4.5],
  ["--color-on-card-muted", "--color-card", 4.5],
  ["--color-accent", "--color-card", 4.5],
  ["--color-on-sheet-accent", "--color-sheet", 4.5],
  ["--color-label-cover", "--color-label-cover-surface", 4.5],
  ["--color-label-todo", "--color-label-todo-surface", 4.5],
] as const;

describe("colour tokens", () => {
  it("defines at least the default kraft theme", () => {
    expect(themeBlocks.map((theme) => theme.name)).toContain("kraft");
  });

  describe.each(themeBlocks)("$name theme", ({ body }) => {
    const declarations = readDeclarations(body);

    describe.each(["light", "dark"] as const)("%s mode", (mode) => {
      it.each(pairings)("%s on %s meets %d:1", (foreground, background, minimum) => {
        const fg = resolveColour(declarations.get(foreground) ?? "", declarations, mode);
        const bg = resolveColour(declarations.get(background) ?? "", declarations, mode);
        expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(minimum);
      });
    });
  });
});
