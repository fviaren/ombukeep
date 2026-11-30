# 0007. Styling and design tokens

- **Status**: Accepted
- **Date**: 2026-11-29

## Context

The UI has to be accessible, responsive and support dark mode (AGENTS.md).
It will include printed output too: the QR sticker sheets from M4. As a
frontend portfolio project, the CSS itself is part of what's being shown.

Forces:

- **Server Components first.** Styling must add no JavaScript in the browser
  and work without any client-side setup.
- **Modern CSS covers most needs.** Nesting, custom properties, container
  queries, `:has()`, cascade layers and `light-dark()` are built into
  browsers now. Those removed most of the reasons for Sass or utility
  frameworks.
- **Consistency without a framework.** Colours, spacing and type should come
  from one set of design tokens, so components don't each invent their own
  values.
- **Privacy.** Pages shouldn't load anything from third parties at viewing
  time, fonts included.

## Decision

1. **CSS Modules for components,** one module per component (AGENTS.md).
   Class names are written in camelCase (`styles.pageTitle`), so they read
   naturally in TypeScript.
2. **A small global layer** in `src/styles/`:
   - a modern reset
   - design tokens
   - base styles for typography, links, focus and forms
   - print styles

   The order is fixed with cascade layers (`@layer reset, tokens, base,
   components`), so component styles always win over global ones without
   specificity fights.
3. **Design tokens as CSS custom properties, in two levels:**
   - **Primitives:** the raw palette, the spacing scale, the type scale,
     radii and durations. They are only used inside the tokens file.
   - **Semantic tokens:** names that describe a role, such as
     `--color-surface`, `--color-text`, `--color-accent`, `--space-m` and
     `--font-size-heading-1`. Components use only these.
4. **Dark mode follows the system setting,** using `color-scheme` and
   `light-dark()` inside the semantic colour tokens. A manual light/dark
   switch can come later and only needs to change `color-scheme`.
5. **Accessibility built into the tokens:**
   - Every text and background pair in the tokens meets WCAG AA contrast, in
     both light and dark mode, checked by the automated accessibility tests.
   - One global `:focus-visible` style that components don't remove.
   - Motion durations become zero when the visitor prefers reduced motion.
   - Font sizes use `rem`, so browser zoom and text-size settings work.
6. **Layout:**
   - Mobile first.
   - Media queries for page layout, and container queries for components,
     so a component adapts to the space it gets rather than to the screen.
   - Logical properties (`margin-inline`, `padding-block`), so the layout
     still works if the text direction ever changes.
7. **Fonts are self-hosted** with `next/font`. They are downloaded at build
   time and served from our own domain, with no requests to font services
   when someone views a page. Which fonts to use is decided in M1.
8. **Print styles for the QR sticker sheets** (`@page`, physical sizes in
   millimetres), designed in M4.
9. **No UI component library.** Interactive pieces build on native elements
   first, such as `<dialog>` for the full-screen photo viewer and the
   `popover` attribute for menus. A library is only considered for a widget
   that's hard to make accessible, with its own approval.
10. **Browser support:** current versions of the major browsers, roughly
    those released from 2024 on, which support all the features above.
    Older browsers get a readable page in light mode.

New dependencies this ADR asks for, as development tools only: `stylelint`
and `stylelint-config-standard`, to keep the CSS consistent (set up in M1).

## Alternatives considered

- **Tailwind.** Fast to build with, consistent, with a large ecosystem. But
  utility classes in the markup hide the CSS skill this portfolio should
  show, the project rules already rule it out, and its main advantage, speed
  across a team, matters less for a solo project.
- **CSS-in-JS.** Libraries that run in the browser fit poorly with Server
  Components. Build-time versions (vanilla-extract, Panda) work, but add
  build tooling for little gain over CSS Modules.
- **Sass.** Native nesting and custom properties cover what we would use it
  for.
- **A component library or theme (MUI, Radix Themes).** Fast and accessible,
  but the app would look like everyone else's and show less of our own work.

## Consequences

- No styling code runs in the browser, and the CSS can be read on its own.
- Visual consistency depends on discipline: components must use semantic
  tokens, never raw values. Stylelint and code review keep that in check.
- Changing the look later, including a manual dark mode switch or a new
  accent colour, mostly means editing the tokens file.
- We build accessible widgets ourselves on native elements, which takes more
  care and needs tests with the keyboard and screen readers.
- Very old browsers get a simpler, light-only page.
