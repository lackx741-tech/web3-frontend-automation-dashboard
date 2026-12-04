import { ENGINES, MODALS, PRIMITIVES } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ engines: ENGINES, modals: MODALS, primitives: PRIMITIVES });
}
