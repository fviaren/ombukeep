# 0004. Owner login

- **Status**: Accepted
- **Date**: 2026-11-29

## Context

People who create and edit albums (owners) need real accounts. People who
only view albums don't: they get in with the album password or, later, an
invite link (ADR 0001). This ADR covers owner login only.

Forces:

- **The full account lifecycle.** Sign up, verify email, sign in, sign out,
  reset a forgotten password, delete the account. All of it has to work and
  be accessible, not just "sign in".
- **Privacy.** Account data should stay in our own database, not with a third
  party (ADR 0002, ADR 0003).
- **Serverless hosting.** Sessions and rate limits can't live in a server's
  memory, because every request may run in a fresh function.
- **Free only** (ADR 0002).
- **A public demo.** Visitors to the portfolio should be able to try the
  owner side without being able to break it or fill up storage.

## Decision

1. **Better Auth**, running inside our app, with its tables stored in our
   Postgres through the Drizzle adapter (ADR 0003).
2. **Email and password only at launch.** Sign-in with Google or passkeys can
   be added later without changing this design.
3. **Email verification is required** before an owner can create an album.
   Verification and password-reset emails are sent through Resend from our
   domain (ADR 0002).
4. **Passwords.** At least 12 characters, with no other composition rules.
   Passwords that appear in known data breaches are rejected using a check
   that never sends the password itself. Better Auth handles the hashing.
5. **Sessions are stored in the database,** in a `Secure`, `HttpOnly`
   cookie. A session lasts 30 days and is extended while in use. Owners can
   see their active sessions and sign out everywhere. Changing the password
   signs out every other session.
6. **Rate limits on every auth endpoint** (sign in, sign up, password reset),
   stored in the database rather than in memory.
7. **Checks happen where the data is read.** Every server component, server
   action and route handler that touches owner data checks the session itself,
   through one shared helper. Next.js middleware may redirect signed-out
   people for convenience, but it is never the only check. A 2025 Next.js
   security issue showed that middleware can be bypassed.
8. **Owners and viewers are kept apart.** Owner sessions and viewer access
   grants (ADR 0001) are separate cookies and separate tables. A signed-in
   owner always sees their own albums without the album password.
9. **The sign-up switch** from ADR 0002 has three settings: open, needs
   approval, or closed.
10. **Deleting an account** removes its albums, pages, short links, access
    grants and files.
11. **The demo account.** The landing page shows the demo owner's sign-in
    details. The demo account cannot upload files, and its content is reset
    to the sample data every night.

New dependencies this ADR asks for: `better-auth` and `resend`.

## Alternatives considered

- **Auth.js (NextAuth).** Built mainly around third-party sign-in (Google,
  GitHub). Email and password is possible but discouraged, and sign-up,
  verification and reset have to be built by hand. The project is now looked
  after by the Better Auth team, who recommend Better Auth for new projects.
- **Hosted services (Clerk, Auth0, Kinde).** The fastest to set up, with free
  tiers. But account data lives with a third party, the free tiers can change,
  and the app becomes tied to their components and pricing.
- **Lucia.** No longer maintained as a library; it is now a guide for
  building auth yourself.
- **Building it ourselves.** Educational, but auth is easy to get subtly
  wrong, and a privacy-first project shouldn't take that risk.
- **Email links only (no passwords).** Nothing to leak and a nice
  experience, but every sign-in depends on email delivery and the free
  plan's daily email limit. It could be added later as an extra option.

## Consequences

- We get the whole account lifecycle without writing the risky parts
  ourselves, and the account data stays in our own database.
- Better Auth's tables become part of our schema and migrations, and upgrades
  to it must be reviewed like any other dependency.
- Email delivery is now needed for sign-up and password reset. If Resend is
  down or the daily limit is reached, new owners have to wait.
- The shared session-check helper is security-critical: every protected
  route needs a test proving that a signed-out visitor and another owner are
  both refused.
- Passkeys and Google sign-in are possible later additions, and each needs
  its own ADR.
