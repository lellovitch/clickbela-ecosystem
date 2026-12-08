import { body, fail, ok, route } from "@/lib/api";
import { checkLogin, createSession, deviceApproved, registerDevice, requestMeta } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { getConfig, now } from "@/lib/db";

// Bloqueio simples contra tentativa de adivinhar senha: 5 erros em 10 min por IP + login.
type G = typeof globalThis & { __portariaLoginFails?: Map<string, number[]> };
const fails = (): Map<string, number[]> => ((globalThis as G).__portariaLoginFails ??= new Map());

export const POST = route(async (req: Request) => {
  const { login, senha } = await body<{ login?: string; senha?: string }>(req);
  const meta = await requestMeta();
  const key = `${meta.ip}:${(login || "").toLowerCase()}`;
  const recent = (fails().get(key) ?? []).filter((t) => now() - t < 10 * 60 * 1000);
  if (recent.length >= 5) return fail(429, "Muitas tentativas. Aguarde 10 minutos ou fale com o gestor.");

  const user = login && senha ? checkLogin(login, senha) : null;
  const ctxLike = { user: user ?? { id: 0, nome: login || "?", login: login || "", papel: "porteiro" as const }, deviceId: meta.deviceId, ip: meta.ip };
  if (!user) {
    recent.push(now());
    fails().set(key, recent);
    audit({ ...ctxLike, user: { ...ctxLike.user, id: 0 } }, "login_falhou", { detalhe: `login: ${login || "(vazio)"}`, alerta: recent.length >= 3 });
    return fail(401, "Usuário ou senha incorretos.");
  }
  fails().delete(key);
  if (meta.deviceId) registerDevice(meta.deviceId, meta.ua);
  if (getConfig("exigir_dispositivo") === "1" && user.papel !== "gestor" && !deviceApproved(meta.deviceId)) {
    audit(ctxLike, "login_dispositivo", { alerta: true });
    return fail(403, "Este aparelho ainda não foi aprovado. Peça ao gestor para liberar em Usuários › Aparelhos.");
  }
  await createSession(user.id, meta.deviceId, meta.ip);
  audit(ctxLike, "login");
  return ok({ ok: true });
});
