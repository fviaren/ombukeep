import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { haveIBeenPwned } from "better-auth/plugins";
import { db } from "@/server/db/client";
import { accounts, rateLimits, sessions, users, verifications } from "@/server/db/schema";
import { sendEmail } from "@/server/email/send-email";
import { passwordResetEmail, verificationEmail } from "@/server/email/templates";
import { env } from "@/server/env";
import { rejectUnchangedPassword } from "./reject-unchanged-password";

const oneHour = 60 * 60;
const oneDay = 24 * oneHour;

const vercelOrigins = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]
  .filter((host): host is string => Boolean(host))
  .map((host) => `https://${host}`);

// Links in emails point here. Production sets BETTER_AUTH_URL and previews use
// their branch address. Locally it follows whichever port the dev server got.
const baseURL = env.BETTER_AUTH_URL ??
  vercelOrigins.at(-1) ?? { allowedHosts: ["localhost:*"], protocol: "http" as const };

// Owner login (ADR 0004)
export const auth = betterAuth({
  appName: "Scrapbook",
  secret: env.BETTER_AUTH_SECRET,
  baseURL,
  trustedOrigins: vercelOrigins,
  database: drizzleAdapter(db, {
    provider: "pg",
    // Neon's HTTP driver can't run multi-step transactions (ADR 0008)
    transaction: false,
    schema: {
      user: users,
      session: sessions,
      account: accounts,
      verification: verifications,
      rateLimit: rateLimits,
    },
  }),
  advanced: {
    database: { generateId: () => crypto.randomUUID() },
  },
  emailAndPassword: {
    enabled: true,
    disableSignUp: env.SIGNUP_MODE === "closed",
    requireEmailVerification: true,
    minPasswordLength: 12,
    maxPasswordLength: 128,
    resetPasswordTokenExpiresIn: oneHour,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail(passwordResetEmail({ to: user.email, name: user.name, link: url }));
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: oneHour,
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail(verificationEmail({ to: user.email, name: user.name, link: url }));
    },
  },
  session: {
    expiresIn: 30 * oneDay,
    updateAge: oneDay,
  },
  rateLimit: {
    enabled: true,
    // Serverless functions don't share memory, so limits live in Postgres
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: oneHour, max: 5 },
      "/request-password-reset": { window: oneHour, max: 5 },
      "/send-verification-email": { window: oneHour, max: 5 },
    },
  },
  hooks: { before: rejectUnchangedPassword },
  plugins: [haveIBeenPwned(), nextCookies()],
});
