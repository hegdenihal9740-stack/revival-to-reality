import { createFileRoute } from "@tanstack/react-router";

async function handle({ request, params }: { request: Request; params: { _splat?: string } }): Promise<Response> {
  const { ApiError, dispatch, serveMedia } = await import("@/lib/sac-api.server");
  const path = `/${params._splat ?? ""}`.replace(/\/+$/, "") || "/";
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  try {
    const media = /^\/media\/([a-f0-9-]{36})$/.exec(path);
    if (media && request.method === "GET") return await serveMedia(request, media[1]!);
    const result = await dispatch(request, request.method.toUpperCase(), path);
    if (result === null) return Response.json({ error: "API route not found." }, { status: 404, headers });
    return Response.json(result, { headers });
  } catch (error) {
    if (error instanceof ApiError) return Response.json({ error: error.message }, { status: error.status, headers });
    console.error("[sac-api]", error);
    return Response.json({ error: "The request could not be completed." }, { status: 500, headers });
  }
}

export const Route = createFileRoute("/api/v1/$")({
  server: {
    handlers: { GET: handle, POST: handle, PUT: handle, DELETE: handle, PATCH: handle },
  },
});
