// Runs once when the server starts, before it handles requests
export const register = async () => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { prepareDatabase } = await import("@/server/db/client");
  await prepareDatabase();

  const { env } = await import("@/server/env");
  if (env.DEMO_ACCOUNT === "on") {
    const { ensureDemoAccount } = await import("@/server/demo/demo-account");
    await ensureDemoAccount();
  }
};
