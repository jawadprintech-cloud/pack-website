import { a2aRoute } from "@/lib/packlegacy-a2a";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const handler = a2aRoute("/.well-known/agent-card.json");
export { handler as GET, handler as HEAD, handler as POST, handler as OPTIONS, handler as PUT, handler as PATCH, handler as DELETE };
