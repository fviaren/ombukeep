# Architecture Decision Records

Short records of the decisions that shape this project: what we chose, why,
and what we gave up. Each ADR is written once. When a decision changes, a new
ADR supersedes the old one.

## Format

File name: `NNNN-short-title.md`. Sections:

- **Status**: Proposed, Accepted, or Superseded by NNNN
- **Context**: the problem and the forces at play
- **Decision**: what we will do
- **Alternatives considered**: what else we looked at, and why not
- **Consequences**: what gets easier, what gets harder

## Index

| ADR                                                        | Title                                      | Status                                             |
| ---------------------------------------------------------- | ------------------------------------------ | -------------------------------------------------- |
| [0001](0001-qr-code-access-model.md)                       | How people who scan a QR code get access   | Accepted, partly superseded by 0009, 0011, 0024    |
| [0002](0002-free-tier-services-only.md)                    | Free-tier services only                    | Accepted                                           |
| [0003](0003-database-and-database-library.md)              | Database and database library              | Accepted, partly superseded by 0008 and 0010       |
| [0004](0004-owner-login.md)                                | Owner login                                | Accepted, partly superseded by 0010                |
| [0005](0005-photo-processing-storage-and-delivery.md)      | Photo processing, storage and delivery     | Accepted, partly superseded by 0013, 0016 and 0017 |
| [0006](0006-video-conversion-storage-and-playback.md)      | Video conversion, storage and playback     | Accepted, partly superseded by 0023                |
| [0007](0007-styling-and-design-tokens.md)                  | Styling and design tokens                  | Accepted                                           |
| [0008](0008-pglite-for-development-and-tests.md)           | PGlite for local development and tests     | Accepted                                           |
| [0009](0009-short-link-redirect-status.md)                 | Short-link redirect status                 | Accepted                                           |
| [0010](0010-album-members-and-roles.md)                    | Album members and roles                    | Accepted                                           |
| [0011](0011-audiences.md)                                  | Audiences                                  | Accepted, partly superseded by 0024                |
| [0012](0012-look-and-feel.md)                              | Look and feel                              | Accepted, partly superseded by 0015                |
| [0013](0013-photo-details.md)                              | Photo details                              | Accepted, partly superseded by 0014 and 0018       |
| [0014](0014-demo-photos-of-the-owners-cat.md)              | Demo photos of the owner's cat             | Accepted, partly superseded by 0020                |
| [0015](0015-photo-screens.md)                              | Photo screens                              | Accepted                                           |
| [0016](0016-signing-storage-links-and-retrying-deletes.md) | Signing storage links and retrying deletes | Accepted                                           |
| [0017](0017-upload-details.md)                             | Upload details                             | Accepted                                           |
| [0018](0018-file-names-in-upload-messages.md)              | File names in upload messages              | Accepted                                           |
| [0019](0019-buttons-and-alignment.md)                      | Buttons and alignment                      | Accepted                                           |
| [0020](0020-demo-photos-and-daily-reset.md)                | Demo photos, uploads and a daily reset     | Accepted                                           |
| [0021](0021-video-details.md)                              | Video details                              | Accepted                                           |
| [0022](0022-video-frames.md)                               | Video frames                               | Accepted                                           |
| [0023](0023-adding-videos.md)                              | Adding videos                              | Accepted                                           |
| [0024](0024-codes-passwords-and-the-album-link.md)         | Codes, passwords and the album link        | Accepted                                           |
