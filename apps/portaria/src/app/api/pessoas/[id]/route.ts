import { body, idParam, ok, route } from "@/lib/api";
import { apiCtx, HttpError } from "@/lib/auth";
import { deletePessoa, updatePessoa, type PessoaInput } from "@/lib/pessoas";

type P = { params: Promise<{ id: string }> };

export const PUT = route(async (req: Request, { params }: P) => {
  const ctx = await apiCtx("supervisor");
  const id = await idParam(params);
  updatePessoa(ctx, id, await body<PessoaInput>(req));
  return ok({ ok: true });
});

export const DELETE = route(async (req: Request, { params }: P) => {
  const ctx = await apiCtx("gestor");
  const id = await idParam(params);
  const { motivo } = await body<{ motivo?: string }>(req);
  if (!motivo || motivo.trim().length < 5) throw new HttpError(400, "Informe o motivo da exclusão (ex.: pedido do titular).");
  deletePessoa(ctx, id, motivo.trim());
  return ok({ ok: true });
});
