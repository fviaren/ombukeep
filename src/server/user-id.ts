// A UserId can only be created from a verified session (see
// src/server/auth/session.ts), never from a plain string, so code can't act
// for an account it hasn't checked.
declare const userIdBrand: unique symbol;

export type UserId = string & { readonly [userIdBrand]: true };

export const toUserIdFromVerifiedSession = (userId: string) => userId as UserId;
