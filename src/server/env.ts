import "server-only";
import { z } from "zod";

// Settings are checked once at startup, so a missing value fails loudly
// instead of halfway through a request. See .env.example.
const isDeployed = process.env.VERCEL === "1";

const developmentSecret = "development-only-secret-not-for-production-use";

const envSchema = z
  .object({
    DATABASE_URL: z.url().optional(),
    // Inside node_modules so the dev server doesn't watch it for code changes
    PGLITE_DATA_DIR: z.string().min(1).default("node_modules/.cache/scrapbook-pglite"),
    BETTER_AUTH_SECRET: z.string().min(32).default(developmentSecret),
    BETTER_AUTH_URL: z.url().optional(),
    RESEND_API_KEY: z.string().min(1).optional(),
    EMAIL_FROM: z.string().min(1).default("Scrapbook <onboarding@resend.dev>"),
    EMAIL_OUTBOX_DIR: z.string().min(1).optional(),
    SIGNUP_MODE: z.enum(["open", "closed"]).default("open"),
    DEMO_ACCOUNT: z.enum(["on", "off"]).default("on"),
  })
  .superRefine((env, context) => {
    if (!isDeployed) return;
    if (!env.DATABASE_URL) {
      context.addIssue({
        code: "custom",
        path: ["DATABASE_URL"],
        message: "Required when deployed",
      });
    }
    if (env.BETTER_AUTH_SECRET === developmentSecret) {
      context.addIssue({
        code: "custom",
        path: ["BETTER_AUTH_SECRET"],
        message: "Set a real secret when deployed",
      });
    }
    if (!env.RESEND_API_KEY) {
      context.addIssue({
        code: "custom",
        path: ["RESEND_API_KEY"],
        message: "Required when deployed",
      });
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  throw new Error(`Invalid settings:\n${z.prettifyError(parsed.error)}`);
}

export const env = parsed.data;
