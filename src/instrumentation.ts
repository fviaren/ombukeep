// A broken demo shouldn't stop the preview from starting
const restoreDemoFilesOnPreview = async () => {
  try {
    const { db } = await import("@/server/db/client");
    const { photoStorage } = await import("@/server/storage/storage");
    const { restoreMissingDemoFiles } = await import("@/server/demo/demo-albums");
    await restoreMissingDemoFiles(db, photoStorage);
  } catch (error) {
    console.error("The demo's photos couldn't be restored on this preview", error);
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
    // Set by Vercel. Production's demo files are already in its bucket.
    if (process.env.VERCEL_ENV === "preview") await restoreDemoFilesOnPreview();
  }
};
