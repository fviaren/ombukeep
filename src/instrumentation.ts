// Runs once when the server starts, before it handles requests
export const register = async () => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { prepareDatabase } = await import("@/server/db/client");
  await prepareDatabase();
};
