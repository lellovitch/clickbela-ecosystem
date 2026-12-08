import { body, fail, ok, route } from "@/lib/api";
import { apiCtx } from "@/lib/auth";
import { audit, consumeQuota } from "@/lib/audit";
import { maskCpf, onlyDigits } from "@/lib/format";
import { searchPessoas } from "@/lib/pessoas";

export const POST = route(async (req: Request) => {
  const ctx = await apiCtx();
  const { q } = await body<{ q?: string }>(req);
  const query = (q || "").trim().slice(0, 80);
  if (query.replace(/\s/g, "").length < 3) return fail(400, "Digite pelo menos 3 caracteres.");
  if (!consumeQuota(ctx)) return fail(429, "Limite de consultas por minuto atingido. Aguarde um pouco.");
  const resultados = searchPessoas(query);
  const d = onlyDigits(query);
  const logged = d.length >= 10 && d.length === query.replace(/[\s.\-()/]/g, "").length ? maskCpf(d) || "número" : query;
  audit(ctx, "busca", { detalhe: `"${logged}" → ${resultados.length} resultado(s)` });
  return ok({ resultados });
});
