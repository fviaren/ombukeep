// What a member may do in an album (ADR 0010). Shared by the database schema
// and the forms, so both accept exactly the same roles.
export const albumRoles = ["owner", "editor"] as const;
export type AlbumRole = (typeof albumRoles)[number];
