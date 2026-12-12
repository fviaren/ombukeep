import "server-only";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { after } from "next/server";
import { demo } from "@/content/demo";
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

// What the demo account may still do. Its login is public (ADR 0010,
// ADR 0020), so anything else would let one visitor change it for the next:
// its password, its name, or signing everyone else out of it.
const demoCanUse = new Set(["/get-session", "/list-sessions", "/sign-in/email", "/sign-out"]);

const refuseDemo = () => {
  throw new APIError("FORBIDDEN", {
    code: "DEMO_ACCOUNT",
    message: "The demo account can't do this",
  });
};

// Emails to the demo's address would go nowhere and use up the sending quota
const mentionsDemoAddress = (ctx: HookContext) => {
  const { email } = readBody(ctx);
  return typeof email === "string" && email.toLowerCase() === demo.email;
};

const guardDemoAccount = async (ctx: HookContext) => {
  if (demoCanUse.has(ctx.path)) return;
  if (mentionsDemoAddress(ctx)) refuseDemo();
  const session = await getSessionFromCtx(ctx);
  if (session?.user.email === demo.email) refuseDemo();
};

export const beforeAuthRequest = createAuthMiddleware(async (ctx) => {
  await guardDemoAccount(ctx);
  if (ctx.path === "/reset-password") await rejectUnchangedPassword(ctx);
  if (ctx.path === "/sign-up/email") await notifyExistingAccount(ctx);
});
