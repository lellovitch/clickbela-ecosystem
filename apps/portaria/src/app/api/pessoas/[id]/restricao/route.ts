import { body, idParam, ok, route } from "@/lib/api";
import { apiCtx } from "@/lib/auth";
import { setRestrito } from "@/lib/pessoas";

export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await apiCtx("supervisor");
  const id = await idParam(params);
  const { restrito, motivo } = await body<{ restrito?: boolean; motivo?: string }>(req);
  setRestrito(ctx, id, !!restrito, motivo || "");
  return ok({ ok: true });
});
