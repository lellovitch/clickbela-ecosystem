import { body, fail, ok, route } from "@/lib/api";
import { createSession, createUser, hasUsers, passwordProblem, registerDevice, requestMeta } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { db, setConfig } from "@/lib/db";

// Primeiro acesso: cria a conta do gestor. Só funciona enquanto não existe nenhum usuário.
export const POST = route(async (req: Request) => {
  if (hasUsers()) return fail(409, "O sistema já foi configurado.");
  const { nome, login, senha, local } = await body<{ nome?: string; login?: string; senha?: string; local?: string }>(req);
  if (!nome?.trim() || !login?.trim()) return fail(400, "Preencha nome e usuário.");
  if (!/^[a-z0-9._-]{3,30}$/i.test(login.trim())) return fail(400, "Usuário: 3 a 30 letras, números, ponto ou traço.");
  const p = passwordProblem(senha || "");
  if (p) return fail(400, p);
  const meta = await requestMeta();
  const id = createUser(nome, login, senha!, "gestor");
  if (local?.trim()) setConfig("nome_local", local.trim().slice(0, 60));
  if (meta.deviceId) {
    registerDevice(meta.deviceId, meta.ua);
    db().prepare("UPDATE dispositivos SET aprovado = 1, nome = ? WHERE id = ?").run("Aparelho do gestor", meta.deviceId);
  }
  await createSession(id, meta.deviceId, meta.ip);
  audit({ user: { id, nome: nome.trim(), login, papel: "gestor" }, deviceId: meta.deviceId, ip: meta.ip }, "usuario", {
    detalhe: "Configuração inicial: conta do gestor criada",
  });
  return ok({ ok: true });
});
