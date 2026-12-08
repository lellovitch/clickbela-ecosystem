import { body, idParam, ok, route } from "@/lib/api";
import { apiCtx } from "@/lib/auth";
import { addFace } from "@/lib/pessoas";

export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await apiCtx("porteiro");
  const id = await idParam(params);
  const { descritor, consentimento } = await body<{ descritor?: number[]; consentimento?: boolean }>(req);
  addFace(ctx, id, descritor as number[], !!consentimento);
  return ok({ ok: true });
});
