import "server-only";
import { APIError, createAuthMiddleware } from "better-auth/api";

// A reset is often a reaction to a suspected leak, so "resetting" to the
// same password would quietly keep the account exposed. Only the current
// password is refused; there is no password history (NIST SP 800-63B
// advises against history rules).
export const rejectUnchangedPassword = createAuthMiddleware(async (ctx) => {
  if (ctx.path !== "/reset-password") return;
  const { token, newPassword } = (ctx.body ?? {}) as { token?: unknown; newPassword?: unknown };
  if (typeof token !== "string" || typeof newPassword !== "string") return;

  const verification = await ctx.context.internalAdapter.findVerificationValue(
    `reset-password:${token}`,
  );
  // An invalid or expired token is refused by the endpoint itself
  if (!verification) return;

  const userAccounts = await ctx.context.internalAdapter.findAccounts(verification.value);
  const currentHash = userAccounts.find((account) => account.providerId === "credential")?.password;
  if (!currentHash) return;

  if (await ctx.context.password.verify({ password: newPassword, hash: currentHash })) {
    throw new APIError("BAD_REQUEST", {
      code: "PASSWORD_UNCHANGED",
      message: "The new password is the same as the current one",
    });
  }
});
