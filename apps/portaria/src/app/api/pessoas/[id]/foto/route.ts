import { fail, idParam, route } from "@/lib/api";
import { apiCtx } from "@/lib/auth";
import { consumeQuota } from "@/lib/audit";
import { getFoto } from "@/lib/pessoas";

export const GET = route(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await apiCtx();
  const id = await idParam(params);
  if (!consumeQuota(ctx, "foto")) return fail(429, "Limite de fotos por minuto atingido.");
  const foto = getFoto(id);
  if (!foto) return fail(404, "Sem foto.");
  return new Response(new Uint8Array(foto), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "no-store, private",
      "Content-Disposition": "inline",
    },
  });
});
