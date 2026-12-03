// The address a request came from, for limiting password guesses. On Vercel
// the platform sets these headers itself, so a visitor can't choose them.
export const clientAddress = (headers: Headers) => {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const address = forwarded || headers.get("x-real-ip")?.trim() || "unknown";
  return address.slice(0, 64);
};
