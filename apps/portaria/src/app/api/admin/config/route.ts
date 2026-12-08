import { body, fail, ok, route } from "@/lib/api";
import { apiCtx } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { setConfig } from "@/lib/db";
import { housekeeping } from "@/lib/pessoas";

const RULES = {
  nome_local: (v: string) => v.trim().length >= 2 && v.length <= 60,
  retencao_dias: (v: string) => /^\d+$/.test(v) && +v >= 30 && +v <= 1825,
  exigir_dispositivo: (v: string) => v === "0" || v === "1",
  prova_de_vida: (v: string) => v === "0" || v === "1",
  limite_buscas_min: (v: string) => /^\d+$/.test(v) && +v >= 5 && +v <= 200,
  inatividade_min: (v: string) => /^\d+$/.test(v) && +v >= 5 && +v <= 720,
  limiar_facial: (v: string) => /^0?\.\d+$/.test(v) && +v >= 0.35 && +v <= 0.65,
} as const;

export const POST = route(async (req: Request) => {
  const ctx = await apiCtx("gestor");
  const b = await body<Record<string, string> & { limparAgora?: boolean }>(req);
  if (b.limparAgora) {
    const n = housekeeping(true) ?? 0;
    return ok({ removidos: n });
  }
  const changed: string[] = [];
  for (const [k, rule] of Object.entries(RULES)) {
    if (b[k] === undefined) continue;
    const v = String(b[k]);
    if (!rule(v)) return fail(400, `Valor inválido para ${k}.`);
    setConfig(k as keyof typeof RULES, v.trim());
    changed.push(`${k}=${v.trim()}`);
  }
  audit(ctx, "config", { detalhe: changed.join(", ") });
  return ok({ ok: true });
});
