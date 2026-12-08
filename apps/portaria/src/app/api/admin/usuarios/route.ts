import { body, fail, ok, route } from "@/lib/api";
import { apiCtx, createUser, passwordProblem } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { hashPassword } from "@/lib/crypto";
import { db } from "@/lib/db";
import { PAPEIS, type Papel } from "@/lib/format";

export const POST = route(async (req: Request) => {
  const ctx = await apiCtx("gestor");
  const { nome, login, senha, papel } = await body<{ nome?: string; login?: string; senha?: string; papel?: Papel }>(req);
  if (!nome?.trim() || !login?.trim()) return fail(400, "Preencha nome e usuário.");
  if (!/^[a-z0-9._-]{3,30}$/i.test(login.trim())) return fail(400, "Usuário: 3 a 30 letras, números, ponto ou traço.");
  if (!papel || !(papel in PAPEIS)) return fail(400, "Escolha o perfil.");
  const p = passwordProblem(senha || "");
  if (p) return fail(400, p);
  if (db().prepare("SELECT 1 FROM usuarios WHERE login = ?").get(login.trim().toLowerCase())) return fail(409, "Este usuário já existe.");
  const id = createUser(nome, login, senha!, papel);
  audit(ctx, "usuario", { detalhe: `Criou ${login.trim().toLowerCase()} (${PAPEIS[papel]})` });
  return ok({ id });
});

export const PATCH = route(async (req: Request) => {
  const ctx = await apiCtx("gestor");
  const { id, ativo, papel, senha } = await body<{ id?: number; ativo?: boolean; papel?: Papel; senha?: string }>(req);
  const u = db().prepare("SELECT id, login FROM usuarios WHERE id = ?").get(Number(id)) as { id: number; login: string } | undefined;
  if (!u) return fail(404, "Usuário não encontrado.");
  if (u.id === ctx.user.id && (ativo === false || (papel && papel !== "gestor")))
    return fail(400, "Você não pode desativar nem rebaixar a própria conta.");
  const mudancas: string[] = [];
  if (typeof ativo === "boolean") {
    db().prepare("UPDATE usuarios SET ativo = ? WHERE id = ?").run(ativo ? 1 : 0, u.id);
    if (!ativo) db().prepare("DELETE FROM sessoes WHERE usuario_id = ?").run(u.id);
    mudancas.push(ativo ? "reativou" : "desativou");
  }
  if (papel) {
    if (!(papel in PAPEIS)) return fail(400, "Perfil inválido.");
    db().prepare("UPDATE usuarios SET papel = ? WHERE id = ?").run(papel, u.id);
    db().prepare("DELETE FROM sessoes WHERE usuario_id = ?").run(u.id);
    mudancas.push(`perfil → ${PAPEIS[papel]}`);
  }
  if (senha) {
    const p = passwordProblem(senha);
    if (p) return fail(400, p);
    db().prepare("UPDATE usuarios SET senha_hash = ? WHERE id = ?").run(hashPassword(senha), u.id);
    db().prepare("DELETE FROM sessoes WHERE usuario_id = ?").run(u.id);
    mudancas.push("trocou a senha");
  }
  audit(ctx, "usuario", { detalhe: `${u.login}: ${mudancas.join(", ")}` });
  return ok({ ok: true });
});
