// A broken demo shouldn't stop a preview, or a local server, from starting
const prepareTestContent = async () => {
  try {
    const { db } = await import("@/server/db/client");
    const { photoStorage } = await import("@/server/storage/storage");
    // Set by Vercel. Production's demo files are already in its bucket.
    if (process.env.VERCEL_ENV === "preview") {
      const { restoreMissingDemoFiles } = await import("@/server/demo/demo-albums");
      await restoreMissingDemoFiles(db, photoStorage);
    }
    const { ensureTestVideos, hasTestVideos } = await import("@/server/demo/test-videos");
    if (hasTestVideos(process.env)) await ensureTestVideos(db, photoStorage);
  } catch (error) {
    console.error("The demo's test content couldn't be prepared", error);
  }
};

// Runs once when the server starts, before it handles requests
export const register = async () => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { prepareDatabase } = await import("@/server/db/client");
  await prepareDatabase();

  const { env } = await import("@/server/env");
  if (env.DEMO_ACCOUNT === "on") {
    const { ensureDemoAccount } = await import("@/server/demo/demo-account");
    await ensureDemoAccount();
    await prepareTestContent();
  }
};
