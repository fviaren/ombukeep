// An AlbumAccess proves that whoever makes the request may see an album:
// one of its members, or a device with a valid access grant (ADR 0001). Only the
// checks in this folder create one, and every query for what visitors see
// requires it, so skipping the check is a type error.
declare const albumAccessBrand: unique symbol;

export type AlbumAccess = {
  readonly albumId: string;
  readonly via: "member" | "grant";
  readonly [albumAccessBrand]: true;
};

export const toAlbumAccess = (albumId: string, via: AlbumAccess["via"]) =>
  ({ albumId, via }) as AlbumAccess;
