import { body, fail, ok, route } from "@/lib/api";
import { apiCtx } from "@/lib/auth";
import { audit, consumeQuota } from "@/lib/audit";
import { getConfig } from "@/lib/db";
import { matchFace } from "@/lib/pessoas";

export const POST = route(async (req: Request) => {
  const ctx = await apiCtx();
  const { descritor, vida, finalidade } = await body<{ descritor?: number[]; vida?: boolean; finalidade?: "cadastro" }>(req);
  // No cadastro a busca só evita duplicidade (não libera entrada), então a prova de vida não é exigida.
  const cadastro = finalidade === "cadastro";
  if (!cadastro && getConfig("prova_de_vida") === "1" && !vida) {
    audit(ctx, "prova_vida_falhou", { alerta: true });
    return fail(400, "Prova de vida obrigatória: peça para a pessoa virar o rosto quando o sistema indicar.");
  }
  if (!consumeQuota(ctx)) return fail(429, "Limite de consultas por minuto atingido. Aguarde um pouco.");
  const matches = matchFace(descritor as number[]);
  audit(ctx, "busca_facial", {
    pessoaId: matches[0]?.pessoa.id ?? null,
    detalhe:
      (cadastro ? "[conferência no cadastro] " : "") +
      (matches.length ? `${matches.length} possível(is) cadastro(s); melhor distância ${matches[0].distancia}` : "Sem cadastro correspondente"),
    alerta: matches.some((m) => m.pessoa.restrito),
  });
  return ok({ matches });
});
