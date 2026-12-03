import { z } from "zod";

// An invitation link: /invitations/<token> (ADR 0010). The token is 32
// random bytes in base64url, as made on the server.
export const invitationTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export const invitationPath = (token: string) => `/invitations/${token}`;

export const parseInvitationPath = (value: unknown) => {
  if (typeof value !== "string" || !value.startsWith("/invitations/")) return null;
  const token = invitationTokenSchema.safeParse(value.slice("/invitations/".length));
  return token.success ? invitationPath(token.data) : null;
};
