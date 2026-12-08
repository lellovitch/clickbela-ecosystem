import { body, fail, ok, route } from "@/lib/api";
import { apiCtx } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";

export const PATCH = route(async (req: Request) => {
  const ctx = await apiCtx("gestor");
  const { id, aprovado, nome, remover } = await body<{ id?: string; aprovado?: boolean; nome?: string; remover?: boolean }>(req);
  const d = db().prepare("SELECT id FROM dispositivos WHERE id = ?").get(id || "");
  if (!d) return fail(404, "Aparelho não encontrado.");
  if (remover) {
    db().prepare("DELETE FROM sessoes WHERE dispositivo_id = ?").run(id!);
    db().prepare("DELETE FROM dispositivos WHERE id = ?").run(id!);
    audit(ctx, "dispositivo", { detalhe: `Removeu aparelho ${nome || id!.slice(0, 8)}` });
    return ok({ ok: true });
  }
  if (typeof aprovado === "boolean") {
    db().prepare("UPDATE dispositivos SET aprovado = ? WHERE id = ?").run(aprovado ? 1 : 0, id!);
    if (!aprovado) db().prepare("DELETE FROM sessoes WHERE dispositivo_id = ?").run(id!);
  }
  if (typeof nome === "string") db().prepare("UPDATE dispositivos SET nome = ? WHERE id = ?").run(nome.trim().slice(0, 40) || null, id!);
  audit(ctx, "dispositivo", {
    detalhe: `${typeof aprovado === "boolean" ? (aprovado ? "Aprovou" : "Bloqueou") : "Renomeou"} aparelho ${nome || id!.slice(0, 8)}`,
  });
  return ok({ ok: true });
});
