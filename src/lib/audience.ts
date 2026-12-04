// Who of an album's visitors may see what (ADR 0011). Shared by the database
// schema and the forms, so both accept exactly the same values.
export const audienceKinds = ["everyone", "named"] as const;
export type AudienceKind = (typeof audienceKinds)[number];

export const pageVisibilities = ["everyone", "audiences"] as const;
export type PageVisibility = (typeof pageVisibilities)[number];

export const audienceNameMaxLength = 40;

// Each guess is checked against every audience's password, so their number
// is capped (ADR 0011)
export const maxAudiencesPerAlbum = 10;

// Who of the album's visitors may see a page. A page limited to audiences
// names at least one, so "limited to nobody" can't be chosen.
export type PageSeenBy =
  | { readonly visibility: "everyone" }
  | { readonly visibility: "audiences"; readonly audienceIds: readonly [string, ...string[]] };

export const seenByEveryone: PageSeenBy = { visibility: "everyone" };
