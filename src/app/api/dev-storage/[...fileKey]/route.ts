import { localStorage } from "@/server/storage/storage";

// Development-only stand-ins for R2's signed links (ADR 0013). Whenever R2 is
// set up, which it always is when deployed, these routes answer "not found".
type Context = { params: Promise<{ fileKey: string[] }> };

const notFound = () => new Response(null, { status: 404 });

export const PUT = async (request: Request, { params }: Context) => {
  if (!localStorage) return notFound();
  return localStorage.handleUpload(request, (await params).fileKey.join("/"));
};

export const GET = async (request: Request, { params }: Context) => {
  if (!localStorage) return notFound();
  return localStorage.handleDownload(request, (await params).fileKey.join("/"));
};
