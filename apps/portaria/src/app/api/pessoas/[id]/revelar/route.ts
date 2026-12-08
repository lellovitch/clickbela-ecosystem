import { body, fail, idParam, ok, route } from "@/lib/api";
import { apiCtx } from "@/lib/auth";
import { audit, consumeQuota } from "@/lib/audit";
import { getPessoa } from "@/lib/pessoas";

// Mostrar CPF/RG/telefone completos exige perfil de supervisor, um motivo e fica registrado.
export const POST = route(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const ctx = await apiCtx("supervisor");
  const id = await idParam(params);
  const { motivo } = await body<{ motivo?: string }>(req);
  if (!motivo || motivo.trim().length < 5) return fail(400, "Informe o motivo para ver os dados completos.");
  if (!consumeQuota(ctx)) return fail(429, "Limite de consultas por minuto atingido.");
  const p = getPessoa(id, true);
  if (!p) return fail(404, "Cadastro não encontrado.");
  audit(ctx, "ver_dados_completos", { pessoaId: id, detalhe: motivo.trim().slice(0, 140) });
  return ok({ cpf: p.cpf, rg: p.rg, telefone: p.telefone });
});
