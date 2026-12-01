import "server-only";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { after } from "next/server";
import { sendEmail } from "@/server/email/send-email";
import { existingAccountEmail } from "@/server/email/templates";

type HookContext = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];

const readBody = (ctx: HookContext) => (ctx.body ?? {}) as Record<string, unknown>;

// A reset is often a reaction to a suspected leak, so "resetting" to the
// same password would quietly keep the account exposed. Only the current
// password is refused; there is no password history (NIST SP 800-63B
// advises against history rules).
const rejectUnchangedPassword = async (ctx: HookContext) => {
  const { token, newPassword } = readBody(ctx);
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
};

// The sign-up form answers the same way for new and existing addresses, so
// it can't reveal who has an account. The real owner of an existing address
// gets an email instead, sent after the response so the reply takes no
// longer for existing accounts.
const notifyExistingAccount = async (ctx: HookContext) => {
  const { email } = readBody(ctx);
  if (typeof email !== "string") return;

  const existing = await ctx.context.internalAdapter.findUserByEmail(email.toLowerCase());
  if (!existing) return;

  const origin = new URL(ctx.context.baseURL).origin;
  const message = existingAccountEmail({
    to: existing.user.email,
    name: existing.user.name,
    signInLink: `${origin}/sign-in`,
    resetLink: `${origin}/forgot-password`,
  });
  after(() => sendEmail(message));
};

export const beforeAuthRequest = createAuthMiddleware(async (ctx) => {
  if (ctx.path === "/reset-password") await rejectUnchangedPassword(ctx);
  if (ctx.path === "/sign-up/email") await notifyExistingAccount(ctx);
});
