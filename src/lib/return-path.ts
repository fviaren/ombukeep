import { parseInvitationPath } from "./invitation-link";
import { parseShortLinkPath } from "./short-code";

// Where to go after signing in or creating an account: back to a scanned
// sticker or an invitation. Nothing else qualifies, so a crafted "next"
// can't send someone to another site.
export const parseReturnPath = (value: unknown) =>
  parseShortLinkPath(value) ?? parseInvitationPath(value);

export const withReturnPath = (path: string, returnTo: string | null) =>
  returnTo ? `${path}?next=${encodeURIComponent(returnTo)}` : path;
