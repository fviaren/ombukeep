import { defineConfig } from "drizzle-kit";

// Migrations are generated from src/server/db/schema.ts into drizzle/ and
// committed. On Vercel they are applied to Neon during the build (ADR 0008).
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  ...(process.env.DATABASE_URL ? { dbCredentials: { url: process.env.DATABASE_URL } } : {}),
});
