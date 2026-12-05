// An AlbumAccess proves that whoever makes the request may see an album, and
// which of its pages (ADR 0001, ADR 0011): a member sees every page, and a
// device sees the pages of the audiences whose passwords it entered. A member
// previewing as an audience sees what that audience sees. Only the checks in
// this folder create one, and every query for what visitors see requires it,
// so skipping the check is a type error.
declare const albumAccessBrand: unique symbol;

export type PageScope =
  | { readonly kind: "all" }
  | { readonly kind: "audiences"; readonly audienceIds: readonly string[] };

export type AlbumAccess = {
  readonly albumId: string;
  readonly via: "member" | "grant";
  readonly scope: PageScope;
  readonly [albumAccessBrand]: true;
};

export const toAlbumAccess = (albumId: string, via: AlbumAccess["via"], scope: PageScope) =>
  ({ albumId, via, scope }) as AlbumAccess;
