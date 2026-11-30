# 0002. Free-tier services only

- **Status**: Accepted
- **Date**: 2026-11-29

## Context

This is a personal portfolio project. The only thing the owner is willing to
pay for is the domain. Every other service must have a free tier that covers
a demo account plus a few real family albums.

Forces:

- **Media is the expensive part.** Photos and especially videos take far more
  storage and bandwidth than everything else combined.
- **Anyone can sign up.** Free tiers are shared by every account. Without
  limits, one person uploading hours of video could use up the storage for
  everyone, or push usage into billed territory.
- **Free tiers change.** Limits and prices can change without much notice, so
  we shouldn't depend on one generous allowance.

## Decision

1. **Services:**

   | Need                  | Service             | Why this one                                                                    |
   | --------------------- | ------------------- | ------------------------------------------------------------------------------- |
   | Hosting               | Vercel (Hobby plan) | Free for personal, non-commercial projects; preview deployment per pull request |
   | Database              | Neon (free plan)    | Plain Postgres; free plan is enough for text data                               |
   | Photo and video files | Cloudflare R2       | 10 GB storage free per month, and no charge when files are viewed               |
   | Email                 | Resend (free plan)  | Password reset and verification emails from our domain                          |
   | Code and checks       | GitHub              | Free repositories and automated checks                                          |

   Login runs inside our own app (to be chosen in a later ADR), so it needs no
   service.

2. **No paid video service.** Videos are converted in the browser and stored
   in R2 like photos (details in the video ADR).
3. **Heavy work happens in the browser.** Resizing photos and converting
   videos runs on the uploader's device, not in server functions, so we stay
   within the hosting plan's limits.
4. **Storage limits per account.** Each account gets a storage quota, and each
   file has a maximum size. The app checks both before handing out an upload
   link. Starting values, to be tuned:
   - 1 GB per account (the owner's own account can be raised by hand)
   - 25 MB per photo before resizing, 500 MB per video before conversion
5. **Sign-ups can be closed.** A setting turns open sign-up off, or makes new
   accounts wait for approval, in case the free storage starts filling up.
6. **Usage alerts.** Billing and usage alerts are turned on wherever a
   service offers them, and the README lists each free-tier limit we rely on.

## Alternatives considered

- **Cloudflare Stream or Mux for video.** Both convert and stream video very
  well. Stream has no free tier. Mux's free plan stores only 10 videos and
  shows a Mux badge on the player, which is too few for a scrapbook.
- **Supabase instead of Neon.** It is also free, but bundles login and file
  storage that we wouldn't use. It also pauses idle free projects.
- **Vercel Blob instead of R2.** Simpler to set up from Vercel, but its free
  allowance is smaller and it ties media storage to the hosting provider.
- **A self-hosted server (a VPS).** It removes most limits, but costs money
  and means running and patching a server ourselves.

## Consequences

- Running the app costs nothing beyond the domain, as long as usage stays
  within the free tiers.
- Storage is the limit we will hit first. The quota and sign-up switch keep
  it under control, and the README will say so honestly.
- Neon's free plan pauses the database when idle. The first visit after a
  quiet period can take a moment longer.
- Vercel's Hobby plan forbids commercial use. If the project ever charges
  money, hosting must move to a paid plan, and that needs a new ADR.
- Converting media in the browser depends on the uploader's browser and
  device. We need clear fallbacks and error messages for older ones.
- Some free tiers may ask for a payment method on file even when nothing is
  billed. The usage alerts are the safety net for that.
