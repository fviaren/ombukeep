// An OwnerId can only be created from a verified session (see
// src/server/auth/session.ts), never from a plain string. Every query for
// owner data requires one, so "forgot to check the owner" becomes a type
// error instead of a data leak (ADR 0003).
declare const ownerIdBrand: unique symbol;

export type OwnerId = string & { readonly [ownerIdBrand]: true };

export const toOwnerIdFromVerifiedSession = (userId: string) => userId as OwnerId;
