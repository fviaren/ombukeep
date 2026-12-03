# 0009. Short-link redirect status

- **Status**: Accepted
- **Date**: 2026-12-02
- **Supersedes**: the "302" in ADR 0001, decision 1

## Context

ADR 0001 says `/p/<code>` answers with a temporary redirect, "302, not 301, so
browsers don't cache it". The point is that the redirect must be temporary:
the page a code leads to can move, and the code may later lead to "This page
is no longer available" instead.

In Next.js, `redirect()` called from a page answers with **307**, not 302.
Both are temporary, and browsers don't cache either one by default. The only
difference is that a 307 keeps the request's method and body, while a 302
lets the browser switch to GET. Scanning a QR code is always a GET, so the
two behave the same here.

## Decision

`/p/<code>` answers the album's owner with a **307 Temporary Redirect**, as
`redirect()` gives it. The rest of ADR 0001's first decision is unchanged:
the redirect is temporary and is never a 301 or 308.

The browser tests check for the 307 and its `Location` header, so a change in
behaviour shows up as a failing test.

## Alternatives considered

- **Keep exactly 302.** It would need a route handler instead of a page,
  because only a route handler can choose its own status. The private and
  "no longer available" screens would then need a second route or a rewrite.
  That is more code for no difference anyone can notice.
- **A permanent redirect (301 or 308).** Rejected for the same reason as in
  ADR 0001: browsers would cache it, and a code whose page moves or is
  deleted would keep sending people to the old address.

## Consequences

- The short-link route stays a single page, using Next.js as intended.
- ADR 0001 keeps its "302" wording, so readers need this ADR to know the
  exact status. The index marks ADR 0001 as partly superseded.
