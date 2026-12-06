import { isLocalRequest } from "@/core/action/agent-run";

/** A 403 response unless the request is aimed at this machine (Host and Origin checked). */
export function rejectNonLocal(request: Request): Response | null {
  if (isLocalRequest(request.headers.get("host"), request.headers.get("origin"))) return null;
  return Response.json({ error: "Disponível apenas em localhost." }, { status: 403 });
}
